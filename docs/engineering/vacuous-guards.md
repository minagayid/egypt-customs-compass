# Guards that pass because they cannot see anything

Four shapes of the same failure, all met on 26 December 2026 on this project. Each one looked like
a guard, ran without an error, and let the bad answer through. They are written down together
because they are one habit: a check that cannot fail is not a check, and the way to tell the
difference is to make it fail on purpose before trusting it.

## 1. A counter that measures its own estimate

A daily allowance was checked against a number the same code had produced a moment earlier, so a
run that spent its whole allowance still read as "under the limit". The counter was not reading
anything external. Test for it: make the external thing say "spent", and see whether the check
notices.

## 2. A fallback that changes precision silently

When the fp16 path was unavailable the code fell back to fp32 and carried on, so a result that had
been computed at half the precision the answer claimed was reported at full precision. The
fallback was not wrong; not saying so was. Test for it: force the fallback and read what the
output claims about itself.

## 3. A check that passes an answer because it contradicts nothing

The echo guard refused a reading that named a body part the person had not mentioned. It passed a
faithful echo followed by "The patient has a mild complaint" and an empty differential, because
there was nothing to contradict. An empty answer is not a safe answer: on a health page it reads
like a finding. Fixed by `readingNamesComplaint` in `lib/homz/echo.mjs` (status `reading_unnamed`).
Test for it: give the check an answer that says nothing at all, not only one that says something
wrong.

**What that guard does not do.** `readingNamesComplaint` stops filler: a reading with no condition
in it, or one made only of the words of a form, is refused. It does not prove the reading is
relevant to the complaint - a named condition for a vague complaint («مش حاسس بنفسي كويس») passes
it. Relevance is the body-part guard's job (`lib/homz/body.mjs`), and it is the body-part guard
that has to keep being right. The condition was deliberately not written as "shares a word with the
complaint": that version refused «التهاب الحلق» for «زوري بيوجعني», which is the correct reading,
because the clinical name and the person's word for the throat are different words. A guard that
refuses right answers gets loosened by the next person who hits it.

## 4. A guard in a layer the person cannot reach

The server refuses more than twelve lab rows (`slice(0, 12)` in the case route). The page could
never send thirteen, so the server guard never fired, and the page quietly discarded the thirteenth
line while telling the person twelve rows were read. Closing the server side would have closed a
row on a register without changing what anybody experiences. The guard has to sit where the input
is lost, and say what it dropped.

## The rule that follows

Before calling a guard done: make it fail on the tree that does not have the fix, and give it an
input that says nothing, not only one that says something wrong. If a guard cannot be reached by
the path a person uses, it is documentation, not protection.

## 5. A test that imports what the developer imports

On 26 December app.js gained `import { namesSymptom } from './symptoms.mjs'` and the build published
that module at /lib/homz/symptoms.mjs only. The tests imported it by the path in the tree, so they
passed. The browser fetched /homzdoctor/symptoms.mjs, got a 404, and a failed module import takes the
whole module graph with it: the Arabic page rendered its form from static HTML and nothing on it
responded. It stayed that way for twenty-three minutes across two builds, with every test green.

A test that imports what the developer imports is not testing what the browser fetches. The guard for
it is tests/homz-page-imports.test.mjs: every relative import in app.js must resolve inside the page's
published directory, and every re-export shim there must point at a file that exists. It fails on the
tree that shipped the breakage.

The general form: for each thing a test proves, ask what the deployed artifact actually does with it,
and check that instead of the tree.
