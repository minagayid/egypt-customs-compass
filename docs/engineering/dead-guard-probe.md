# A guard is only real when an input makes it fire

Written 25 December 2026, after the Innovator retraction gate passed every test and
protected nothing on the live page.

## The rule

A guard has two halves: the code that acts on a condition, and the data that can carry the
condition. Tests exercise the first half. They cannot see the second, because they feed the
guard a payload the test itself wrote. The page's own registers decide what the guard
actually receives, and a field nobody requested arrives as nothing at all - not as false,
not as empty, as absent.

So a guard is verified in two places:

1. A unit test for the decision, with the condition set both ways.
2. A probe of the live page with an input that must produce the condition.

If step 2 has never been run, the guard is code-verified, not verified. Say so in those
words rather than "done".

## The probe that found this one

Guard: a retracted paper may not be selected, may not be forwarded to a model, and says so
on its row.

Input: a topic that is full of retractions - `hydroxychloroquine covid` - because a guard
against retractions that never meets one proves nothing. Any topic where the guarded
condition is common will do; the point is to choose the input for the condition, not for the
topic.

Before, on the served page:

    POST /api/innovator/papers {"query":"hydroxychloroquine covid","perPage":50}
    rows 97, retracted 0, corrected 0

The rows carried the `retracted` key, so the reader was live and the tests passed. The cause
was upstream of both: Crossref was asked with a `select` list that omitted `update-to` and
`relation`, and OpenAlex with one that omitted `is_retracted`. Neither register sends a field
that was not requested.

After, same query, same registers:

    rows 14, retracted 2, corrected 1
    10.1016/s0140-6736(20)31180-6  RETRACTED: Hydroxychloroquine or chloroquine...
    10.1016/s0140-6736(20)31324-6  Retraction-Hydroxychloroquine or chloroquine...

The row count fell because the query string was more specific; the two flags are the point.

## Reproduce it in twenty minutes

Every step is a public request; nothing needs an account.

1. Ask the register directly whether it holds the field. This is the step that would have
   caught it in a minute:

       curl -s 'https://api.openalex.org/works?filter=doi:10.1056/nejmoa1200303&select=id,doi,is_retracted' \
         | jq '.results[0].is_retracted'          # true, when is_retracted is in the select list

   Remove `is_retracted` from the select and the key disappears from the answer entirely -
   not false, absent.

2. Ask the page's own search whether the flag survives the pipeline. Choose a topic where
   the guarded condition is common, then count:

       curl -s -X POST https://atlasworkbench.pages.dev/api/innovator/papers \
         -H 'content-type: application/json' \
         -d '{"query":"hydroxychloroquine covid","perPage":50}' \
         | jq '[.rows[] | select(.retracted==true)] | length'      # 0 while the field was unrequested

   Note the query limit: more than eight words answers 400 `public_keywords_required`, and a
   400 with an empty body reads exactly like an empty result if you do not check the status.

3. Ask the served page, because the API and the page are different code. Search the exact
   title in the box, then read the rendered rows rather than the source:

   - `Hydroxychloroquine or chloroquine with or without a macrolide` returned 91 checkboxes
     with the two Lancet retracted records in it, both disabled, both labelled
     "Retracted, so it cannot be selected".
   - `hydroxychloroquine`, one word, returned 97 rows with no retracted record in it at all.
     Two correct readings of the same build, different result sets - so a served check is
     only reproducible with the exact string typed, and a row that says "I searched and saw
     X" has to carry that string.

## What to check before calling a guard closed

- Does the register payload actually contain the field? Fetch one record directly from the
  register and look, rather than assuming the adapter's field name is right.
- Is the field named in the request? A `select` list, a `fields` parameter or a GraphQL
  projection can silently remove it.
- Does the live page show the guarded state for an input chosen to produce it?
- Does the exported file carry it, if the guard is about evidence a person keeps?

## The same shape, seen twice today

- A retraction flag that was never requested: 0 flagged rows on a topic full of retractions.
- An export that printed `undefined` for every register: two payload shapes reached one line
  and only one was read. Same failure - the data did not have the shape the code assumed,
  and no test could see it because the tests wrote the data.
