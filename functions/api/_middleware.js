// Every API answer is about a question, and a cache that ignores the question answers the
// wrong one. This was not theoretical: /api/genopedia served one cached response for every
// property term, so eight different queries in a row all came back as the same GO term, and
// the route looked broken when it was only being answered from a cache key that dropped the
// query string.
//
// An answer that depends on the query is not cacheable by a shared cache at all. Some routes
// sent `public, max-age` because the handler's own cache reads that header to decide what it
// may keep: that cache is keyed on the full request and is the layer that should hold these
// answers, but the header also told the edge to keep them. Three people were fooled by one
// stale entry today, so the rule is now enforced here, once, for every /api route:
//   - Cache-Control: no-store is what a browser and a shared cache obey, and it replaces
//     whatever the route sent;
//   - Cloudflare-CDN-Cache-Control and CDN-Cache-Control are what the edge obeys when a cache
//     rule says "cache everything" for a path, and neither was ever set.
// The handler's own cache is untouched: it still stores what it decided to store, under a key
// built from the whole request.
//
// Page assets keep their own caching. Only answers that depend on a request stop being cached.
export async function onRequest(context) {
  const response = await context.next();
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store');
  headers.set('Cloudflare-CDN-Cache-Control', 'no-store');
  headers.set('CDN-Cache-Control', 'no-store');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
