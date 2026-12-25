// Regenerate the sentence-corpus snapshot from the test files that hold the corpus.
//
// The snapshot in tests/fixtures/homz-sentence-levels.json is derived data: every sentence in the
// HomzDoctor tests, with the level the fixed warning table gives it today. It is committed on
// purpose - the guard's whole value is that a level moving is a diff somebody has to look at - but
// git treats it as text, so every lane whose patch touches a HomzDoctor test conflicts on it, and
// the recipe ("take main's copy, run HOMZ_CORPUS_UPDATE=1, git am --continue") has had to be
// rediscovered three times today.
//
// So it gets a merge driver. The corpus lives in the test files, which git merges correctly; the
// snapshot can always be rebuilt from them, so a merge or a rebase resolves this file by
// regenerating it instead of merging two sets of lines.
//
//   node scripts/homz-corpus-snapshot.mjs [output-path]
//
// With no argument it rewrites the committed fixture. A merge driver passes %A, the file git is
// resolving in place. It exits non-zero rather than writing a partial snapshot if the corpus cannot
// be read, so a broken test file cannot quietly become a new baseline.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2] || path.join(root, 'tests/fixtures/homz-sentence-levels.json');

const { corpus } = await import(path.join(root, 'tests/homz-sentences.mjs')).catch((error) => {
  console.error('could not read the corpus from tests/homz-sentences.mjs, so the snapshot cannot be '
    + 'rebuilt: ' + (error && error.message ? error.message : error));
  console.error('That is the corpus extractor behind tests/homz-sentence-corpus.test.mjs. Fix that '
    + 'file, or resolve the merge by hand and run HOMZ_CORPUS_UPDATE=1 node --test '
    + 'tests/homz-sentence-corpus.test.mjs.');
  process.exit(1);
});
const { screen } = await import(path.join(root, 'functions/api/homz/redflags.mjs'));
const { readableByPatternList } = await import(path.join(root, 'lib/homz/language-guard.mjs'));

// Only the sentences the fixed list can read get a recorded level. A French sentence in a test
// name is not a routine case; it is one the list cannot read, and recording a level for it is the
// false claim the not-screened work removed. This filter has to match the corpus test exactly, or
// the driver would write a snapshot that the test then reports as changed in every direction.
const sentences = corpus().filter((text) => readableByPatternList(text).readable);
if (!sentences.length) {
  console.error('the corpus is empty, so the snapshot would record nothing: refusing to write it. '
    + 'That is tests/homz-sentences.mjs reading no test files, or the language guard refusing every '
    + 'sentence - both are a corpus test failing, not a snapshot to rebuild.');
  process.exit(1);
}

const levels = {};
for (const text of sentences) levels[text] = screen(text).level;

writeFileSync(target, JSON.stringify({ count: sentences.length, levels }, null, 1) + '\n');
console.log(`wrote ${sentences.length} sentences to ${target}`);
