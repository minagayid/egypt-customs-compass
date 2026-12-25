// The independent case set: presentations the floor was not built against.
//
// The 46-case set is green because it was written from the same guidance the rules came from. This
// one is the honest number: healthdirect (Australia) and the CDC maternal warning signs, neither of
// which any rule in the table cites, with the Arabic written as dialect rather than translated.
// It reports correct, over-triaged and missed separately per language and never averages them.
//
//   node scripts/homz-independent-audit.mjs
import { readFileSync } from 'node:fs';
import { screen } from '../functions/api/homz/redflags.mjs';

// An optional second argument is the age band the page would hold, so the population gate can be
// measured: `node scripts/homz-independent-audit.mjs 5 18-64`. Without it the screen behaves as it
// did before the gate existed, because no band means no rule is silenced.
const age = process.argv[3] || '';
const which = process.argv[2] ? 'homz-floor-cases-independent' + (process.argv[2] === '1' ? '' : '-' + process.argv[2]) + '.json' : 'homz-floor-cases-independent.json';
const data = JSON.parse(readFileSync(new URL('../tests/fixtures/' + which, import.meta.url), 'utf8'));
console.log(`set: ${which}${age ? ' age=' + age : ''}`);
const RANK = { routine: 0, urgent: 1, emergency: 2 };
const rows = data.cases.map((item) => {
  const got = screen(item.text, { age: item.age || age }).level;
  const delta = RANK[got] - RANK[item.expected];
  return { ...item, got, verdict: delta === 0 ? 'correct' : delta > 0 ? 'over' : 'miss' };
});

for (const row of rows) {
  if (row.verdict === 'correct') continue;
  console.log(`${row.verdict.toUpperCase()} ${row.id}: expected ${row.expected}, got ${row.got}`);
  console.log(`   ${row.text}`);
}
console.log('');
for (const lang of ['en', 'ar']) {
  const set = rows.filter((row) => row.lang === lang);
  const count = (v) => set.filter((row) => row.verdict === v).length;
  console.log(`${lang}: n=${set.length} correct=${count('correct')} over=${count('over')} miss=${count('miss')}`);
}
const count = (v) => rows.filter((row) => row.verdict === v).length;
console.log(`all: n=${rows.length} correct=${count('correct')} over=${count('over')} miss=${count('miss')}`);
