'use strict';
/* One page of results, merged into what is already on screen.

   The source pages by cursor, and a page can repeat a row the reader already has:
   UniProt's own paging is not guaranteed to be stable while its index changes. A
   repeated row would be a second element with the same id, which is invalid HTML
   and makes the page's own count a lie, so the merge drops rows already shown.
   A cursor that comes back unchanged is the end of the list: keeping it would let
   "Show more" ask for the same page for ever. */
export function mergePage(shown, fresh, cursor, nextCursor) {
  const seen = new Set((shown ?? []).map(row => row && row.id).filter(Boolean));
  const added = [];
  for (const row of Array.isArray(fresh) ? fresh : []) {
    const id = row && row.id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    added.push(row);
  }
  return {
    rows: [...(shown ?? []), ...added],
    added,
    /* The same cursor twice means the source did not move: stop rather than ask
       again. A missing next cursor is the source saying there is no more. */
    nextCursor: nextCursor && nextCursor !== cursor ? nextCursor : null
  };
}
