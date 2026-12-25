## Work item: the talk retrieval fallback is Arabic-only (26 Dec 00:52)

The fallback added in be1748e answers from the guide's own index when every model is spent. That
index is 456 Arabic paragraphs of the Saudi examination guide, so an Arabic question retrieves a
paragraph with its number and an English question retrieves nothing and falls through to the
capacity sentence. The site serves eight languages, so six of them have no fallback answer.

Size of the job, so the decision is informed:
- The English guide's own text is the source, not a translation of the Arabic index: the paragraphs
  have to come from the published English edition, or the citation points at a paragraph number a
  reader of the English guide cannot find.
- Either a second index over the English guide (456 paragraphs, the same BM25 build, the same
  citation check) or a bilingual index with a language tag per paragraph.
- The overlap floor (a third of the question's content words) has to be re-measured per language:
  Arabic stems differently from English, and the same number will not mean the same thing in both.

Not a tonight job. Written down so the hole is a work item rather than a surprise.
