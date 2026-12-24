// The MCP Server Card for the endpoint in functions/mcp/index.js, per SEP-2127.
//
// A card is a claim, so it is served from the same commit as the server it describes and
// names the one endpoint that exists. It is also listed in /.well-known/ai-catalog.json,
// which is how a client is meant to find it: the card is not discovered by guessing a
// path, it is advertised.

const CARD = {
  $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
  // Reverse DNS of atlasworkbench.pages.dev, then the service name.
  name: 'dev.pages.atlasworkbench/customs',
  version: '1.0.0',
  title: 'Atlas Workbench customs',
  description: 'Egyptian import-duty estimates and the reference exchange rate the site uses.',
  remotes: [{ type: 'streamable-http', url: 'https://atlasworkbench.pages.dev/mcp' }],
};

export async function onRequest({ request }) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, OPTIONS',
        'access-control-allow-headers': 'content-type, accept',
      },
    });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD, OPTIONS', 'access-control-allow-origin': '*' } });
  }
  return new Response(request.method === 'HEAD' ? null : JSON.stringify(CARD, null, 2), {
    status: 200,
    headers: {
      'content-type': 'application/mcp-server-card+json',
      'access-control-allow-origin': '*',
      'cache-control': 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
    },
  });
}
