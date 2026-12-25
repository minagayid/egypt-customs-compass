// Markdown for agents: a request that asks for `text/markdown` gets the page as
// markdown, and a browser asking for HTML gets the HTML it always got.
//
// Cloudflare has a native version of this, Markdown for Agents, and it is not used
// here for two reasons that are both checkable: it is a zone setting ("for enabled
// zones"), and this project is a pages.dev hostname whose account has no zones at
// all; and Cloudflare's own FAQ lists it for Pro, Business, Enterprise and SSL for
// SaaS customers, not the free plan this project runs on. So the conversion is done
// once at build time - scripts/build-markdown.py writes a .md beside every page - and
// this middleware only decides which of the two files a request gets.
//
// The rules are the ones content negotiation has: markdown is served when the client
// asks for it and does not rank HTML higher, both answers carry `Vary: Accept` so a
// cache keeps them apart, and anything this does not understand falls through to the
// site exactly as before. Nothing here runs for a request that did not ask for
// markdown beyond one header read.

const MARKDOWN_Q = /text\/markdown\s*(?:;\s*q=([0-9.]+))?/i;
const HTML_Q = /text\/html\s*(?:;\s*q=([0-9.]+))?/i;

function q(match) {
  if (!match) return null;
  return match[1] === undefined ? 1 : Number(match[1]);
}

export function wantsMarkdown(accept) {
  if (!accept) return false;
  const markdown = accept.match(MARKDOWN_Q);
  if (!markdown) return false;
  const markdownQ = q(markdown);
  if (!(markdownQ > 0)) return false;
  const htmlQ = q(accept.match(HTML_Q));
  if (htmlQ !== null && htmlQ > markdownQ) return false;
  return true;
}

// Where the markdown twin of a page lives. The build writes index.md beside every
// index.html, and x.md beside every x.html, so the mapping is the file's own path.
export function markdownPath(pathname) {
  if (pathname.endsWith('/')) return pathname + 'index.md';
  if (pathname.endsWith('.html')) return pathname.slice(0, -5) + '.md';
  if (!/\.[a-z0-9]+$/i.test(pathname)) return pathname + '/index.md';
  return null;
}

// The _headers file asks for these on /* and the served responses do not carry them: what is
// served is access-control-allow-origin and cache-control from that file and nothing else, so
// that rule is applied in part. Rather than guess at the parser, the headers that cannot change
// how a page renders are set here, where a served read can prove them. The site-wide CSP stays
// out of this change on purpose: a CSP that is wrong breaks pages silently, and it needs its own
// build and its own served read. max-age without includeSubDomains because this host is a
// pages.dev subdomain, not a domain of ours.
const SECURITY_HEADERS = {
  'strict-transport-security': 'max-age=31536000',
  'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const name of Object.keys(SECURITY_HEADERS)) headers.set(name, SECURITY_HEADERS[name]);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function onRequest(context) {
  const { request, next, env } = context;
  if (request.method === 'GET' || request.method === 'HEAD') {
    if (wantsMarkdown(request.headers.get('Accept'))) {
      const url = new URL(request.url);
      const target = markdownPath(url.pathname);
      if (target && env && env.ASSETS) {
        const asset = await env.ASSETS.fetch(new URL(target, url.origin));
        if (asset.ok) {
          const headers = new Headers(asset.headers);
          headers.set('content-type', 'text/markdown; charset=utf-8');
          headers.set('vary', 'Accept');
          headers.set('x-content-type-options', 'nosniff');
          headers.set('cache-control', 'public, max-age=0, must-revalidate');
          // The HTML this was converted from, for a client that wants to check.
          headers.set('link', `<${url.pathname}>; rel="alternate"; type="text/html"`);
          return withSecurityHeaders(new Response(request.method === 'HEAD' ? null : asset.body, { status: 200, headers }));
        }
      }
    }
  }
  return withSecurityHeaders(await next());
}
