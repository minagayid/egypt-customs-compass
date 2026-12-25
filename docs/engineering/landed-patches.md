# Landed patches, and the commit they became

A lane that has no GitHub credentials sends a patch. The deploy owner applies it and pushes it,
and from that moment the lane's SHA exists nowhere: it is not an ancestor of main, it is not a
tag, and `git cat-file` on it in a clone of the repository fails. QA found this on 25 December
when the gate table named 22cc569 for D-02 and 676b8f0 for H-03 and neither resolved. A row that
says "as expected" against a SHA nobody can resolve is the author's claim, not a check.

So every patch landed from here carries the source head in its commit message, as a trailer:

    Patch-Source: 4e20a93 homz-clinical (dentaloop-d02-homz-h03-314f75d1.patch)

and the table below is the record for what landed before the trailer existed. The trailer is the
form that survives a rebase, because it travels inside the commit that is actually on main.

| landed commit | what it is | source head the lane sent | how it was recorded |
| --- | --- | --- | --- |
| fb7e05e | 0050: the review is by the owner, and the decisions wait on his page | 1f628cc13dc608a924225b1c3410a78e64a2552e | the patch file's own From line; no trailer |
| e4c864e, 4719ea1, 1409f2b | D-02 and H-03, rebased onto d1ca076 | 4e20a93 (lane's rebased head; earlier heads 22cc569 and 676b8f0 named in the gate table) | the patch file's From line plus the lane's message; no trailer |
| 1a1e3a6 | the emergency card tells the person to get help | authored here | not a patch |
| 8f0c1df | a page that cannot read the language does not say "no pattern matched" | authored here | not a patch |

Two things this table does not fix, and they are worth saying out loud:

- The lane's own intermediate commits (22cc569, 676b8f0, 4eeaf4c) are still unresolvable. The
  mapping above resolves the patch, not each commit inside it. If a gate row must name one of
  those, it should name the landed commit instead, because that is the thing that is served.
- A rebase changes the landed SHA. The table is a record, not a promise: the trailer on the
  commit is what stays true, and the table is corrected when it is not.
