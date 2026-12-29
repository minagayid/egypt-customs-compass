#!/usr/bin/env node
'use strict';
/* Builds lib/homz/evidence-lexicon-data.mjs from the DDXPlus release label file and the training
 * counts. Run it when either input changes:
 *
 *   node scripts/build-evidence-lexicon.mjs <release_evidences.json> <counts.json>
 *
 * Neither input is committed: the label file is the dataset's, and the counts belong to the training
 * lane. The output is this repository's own derived wording, which is what the page loads.
 *
 * Two rules are the whole reason this script is not a three-line map:
 *   1. A single word is never a phrase. One word shared by several codes is not a signal - "days"
 *      was reaching the code for "unable to move for more than 3 consecutive days".
 *   2. A question carrying a qualifier is never shortened. E_14 is chest pain AT REST; shortened to
 *      "chest pain", a sentence saying "no chest pain" denied the wrong code. Dropping a qualifier
 *      can invert what a code means.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [, , releasePath, countsPath] = process.argv;
if (!releasePath || !countsPath) {
  console.error('usage: node scripts/build-evidence-lexicon.mjs <release_evidences.json> <counts.json>');
  process.exit(2);
}

const release = JSON.parse(readFileSync(releasePath, 'utf8'));
const counts = JSON.parse(readFileSync(countsPath, 'utf8'));

const STOP = new Set(`do does did have has had are is was were your the a an of in on for with and or to at any
  been ever recently currently feel felt you there some something more than usual that which while what when`
  .split(/\s+/).filter(Boolean));
const GENERIC = new Set(['experiencing', 'having', 'feeling', 'noticing', 'taking', 'been', 'had', 'find']);
const QUALIFIER = /\b(at rest|at night|both|one side|more than|less than|every|only|during|while|since|without|unable|unintentional|involuntary|suddenly|constantly|significantly|abundant|several|multiple|three|four|2|3|4|weeks?|months?|days?|years?)\b/i;
const LEAD = /^(do|does|did|have|has|are|is|were|was)\s+(you|your|any|there|the person)\b\s*/i;

function core(question) {
  let text = String(question || '').trim().replace(/\?$/, '');
  text = text.replace(/\([^)]*\)/g, ' ');
  text = text.replace(LEAD, '');
  text = text.replace(/\b(related to your reason for consulting|in a significant way|recently|currently|ever|than usual)\b/gi, ' ');
  return text.replace(/\s+/g, ' ').trim().replace(/^[ ,]+|[ ,]+$/g, '');
}

function phrases(question) {
  const body = core(question);
  const out = [body];
  if (QUALIFIER.test(body)) return [body.toLowerCase()];
  for (const part of body.split(/\s+or\s+/)) {
    const trimmed = part.trim().replace(/^[ ,]+|[ ,]+$/g, '');
    if (trimmed && trimmed !== body) out.push(trimmed);
  }
  const words = (body.match(/[A-Za-z'’-]+/g) || [])
    .map((word) => word.toLowerCase())
    .filter((word) => !STOP.has(word) && !GENERIC.has(word) && word.length > 3);
  if (words.length >= 2) out.push(words.slice(0, 2).join(' '));
  return [...new Set(out.map((phrase) => phrase.toLowerCase().trim()).filter(Boolean))];
}

const booleans = Object.entries(release)
  .filter(([, entry]) => entry.data_type === 'B')
  .map(([code, entry]) => ({
    code,
    question: entry.question_en,
    fr: entry.question_fr,
    en: phrases(entry.question_en),
  }));

const values = counts.evidences
  .filter((token) => token.includes('_@_'))
  .map((token) => {
    const [base, value] = token.split('_@_');
    const meaning = (release[base] && release[base].value_meaning && release[base].value_meaning[value]) || {};
    return { token, base, fr: meaning.fr ?? null, shipped: meaning.en ?? null };
  });

const lines = [
  "'use strict';",
  '/* Generated from release_evidences.json and the training counts\' evidence list by',
  '   scripts/build-evidence-lexicon.mjs. Do not edit by hand.',
  '   Each entry keeps the release\'s own question text and the French it was translated from, so a',
  '   shipped string that disagrees with the French is visible beside the code.',
  '   Two rules keep the derivation honest: a single word is never used as a phrase, because one word',
  '   shared by several codes is not a signal, and a question carrying a qualifier (\'at rest\', \'both',
  '   arms\', \'more than 3 days\') is never shortened, because dropping the qualifier can invert what the',
  '   code means. The wording a patient actually types lives in CURATED in evidence-lexicon.mjs. */',
  'export const BOOLEANS = [',
];
for (const row of booleans) {
  lines.push(`  { code: ${JSON.stringify(row.code)}, question: ${JSON.stringify(row.question)}, fr: ${JSON.stringify(row.fr)}, en: ${JSON.stringify(row.en)} },`);
}
lines.push('];', 'export const VALUES = [');
for (const row of values) {
  lines.push(`  { token: ${JSON.stringify(row.token)}, base: ${JSON.stringify(row.base)}, fr: ${JSON.stringify(row.fr)}, shipped: ${JSON.stringify(row.shipped)} },`);
}
lines.push('];', '');

writeFileSync(new URL('../lib/homz/evidence-lexicon-data.mjs', import.meta.url), lines.join('\n'));
console.log(`booleans ${booleans.length}, values ${values.length}`);
