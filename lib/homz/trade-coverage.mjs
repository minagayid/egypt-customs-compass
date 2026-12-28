// What the trade-name card is allowed to answer for, per country.
//
// The ask was active ingredient to local trade name in Egypt, Canada, the United States, the United
// Kingdom and Australia. One of those has a sourced list in this repo - Health Canada's register -
// and the other four do not. The rule from Mina is that a country is not shipped when it is not, and
// that no brand name is invented to fill the gap, so the gap is stated on the card instead of being
// left as blank space. Blank space is the dangerous shape: a person in Cairo reading a card that
// shows nothing for Egypt learns "no product is registered", when what happened is that nobody read
// the Egyptian register.
//
// This module is the single place that list lives. The page reads it to decide what to say; the tests
// read it to check that a country cannot be marked shipped without naming its authority, licence and
// date, and that a country marked not-shipped carries no names at all.
import COVERAGE from '../../data/homzdoctor/trade-name-coverage.json' with { type: 'json' };

export const COUNTRIES = COVERAGE.countries;
export const READ_AT = COVERAGE.read_at;

/** The countries the product names, in the order the card lists them. */
export const NAMED = COUNTRIES.map((row) => row.code);

export const shipped = () => COUNTRIES.filter((row) => row.status === 'shipped');
export const notShipped = () => COUNTRIES.filter((row) => row.status !== 'shipped');

/** The row for a country code, or null. No code is guessed and none is defaulted to Canada. */
export function coverageFor(code) {
  const key = String(code || '').trim().toUpperCase();
  return COUNTRIES.find((row) => row.code === key) || null;
}

/** Whether the card may show names for this country. False for anything it does not know. */
export function namesAllowed(code) {
  const row = coverageFor(code);
  return Boolean(row && row.status === 'shipped');
}

/**
 * The line the card shows about coverage, in the page's language. It names the countries that are
 * covered and the ones that are not, and it never names a product.
 */
export function coverageLine(lang = 'en') {
  const have = shipped();
  const haveNot = notShipped();
  if (!haveNot.length) return '';
  const list = (rows, key) => rows.map((row) => row[key]).join(lang === 'ar' ? '، ' : ', ');
  if (lang === 'ar') {
    return `الأسماء هنا من سجل ${list(have, 'name_ar') || '—'} بس. `
      + `${list(haveNot, 'name_ar')} مش مغطّاة: محدش قرأ سجل الأدوية بتاعها، فمفيش اسم منتج بيتعرض ليها. `
      + 'الفراغ مش معناه إن مفيش منتج مسجّل.';
  }
  return `The names here come from the ${have.map((row) => row.name_en).join(', ') || 'no'} register only. `
    + `${list(haveNot, 'name_en')} are not covered: nobody has read that country's register, so no product name is shown for them. `
    + 'An empty card does not mean no product is registered.';
}

/**
 * Structural checks a row must pass. Returned rather than thrown so the test can print every problem
 * at once, and so a caller that reads the file at runtime can refuse to render on a broken row.
 */
export function coverageProblems(rows = COUNTRIES) {
  const problems = [];
  for (const row of rows) {
    const where = row.code || '(no code)';
    if (!row.code || !row.name_en || !row.name_ar) problems.push(`${where}: missing code or name`);
    if (!row.authority) problems.push(`${where}: no authority named`);
    if (row.status === 'shipped') {
      if (!row.file) problems.push(`${where}: shipped without a file`);
      if (!row.licence) problems.push(`${where}: shipped without a licence`);
      if (!row.retrieved) problems.push(`${where}: shipped without a date`);
    } else if (!row.why) {
      problems.push(`${where}: not shipped and no reason given`);
    }
    if ('names' in row || 'brand' in row || 'brands' in row) problems.push(`${where}: a coverage row may not carry product names`);
  }
  const codes = rows.map((row) => row.code);
  if (new Set(codes).size !== codes.length) problems.push('a country appears twice');
  return problems;
}
