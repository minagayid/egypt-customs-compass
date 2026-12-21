// Every API answer is about a question, and a cache that ignores the question answers the
// wrong one. This was not theoretical: /api/genopedia served one cached response for every
// property term, so eight different queries in a row all came back as the same GO term, and
// the route looked broken when it was only being answered from a cache key that dropped the
// query string.
//
// The routes themselves already say no-store. What was missing is the header the edge reads
// when a cache rule says "cache everything" for a path: Cloudflare honours
// Cloudflare-CDN-Cache-Control and CDN-Cache-Control for its own cache, and neither was set.
// Both are set here for every /api route, in one place, so a new route cannot forget.
//
// Page assets keep their own caching. Only answers that depend on a request stop being cached.
export async function onRequest(context) {
  const response = await context.next();
  const headers = new Headers(response.headers);
  headers.set('Cloudflare-CDN-Cache-Control', 'no-store');
  headers.set('CDN-Cache-Control', 'no-store');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
