// The MCP server: the site's two public customs tools, over Streamable HTTP.
//
// This exists because a Server Card is a claim that a server answers somewhere, and
// until now nothing did. What is behind the two tools is the site's own API - the same
// POST /api/customs/estimate and GET /api/customs/fx the pages call - so the server adds
// no capability of its own: no account, no storage, no write path, and nothing that
// costs money per call. The estimate tool takes a code or a description only; links and
// photographs are refused here, because those are the two inputs that reach a model and
// a stranger with a client should not be able to spend that.
//
// Transport: MCP Streamable HTTP, protocol 2025-06-18 (2025-03-26 and 2024-11-05 are
// accepted from a client that asks for them). Stateless - no session id is issued and
// no SSE stream is offered, which the transport allows: a POST is answered with one
// application/json object and a GET gets 405.

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const LATEST = PROTOCOLS[0];
const SERVER = { name: 'atlas-workbench-customs', version: '1.0.0', title: 'Atlas Workbench customs' };

const MAX_BODY = 16 * 1024;
const UPSTREAM_TIMEOUT_MS = 20000;

// Best-effort, per isolate: a client that floods one isolate is slowed, and Cloudflare's
// own protections sit in front of the rest. It is not a quota and does not pretend to be
// one; what actually keeps this cheap is that neither tool can reach a model.
const WINDOW_MS = 60 * 1000;
const MAX_CALLS_PER_WINDOW = 30;
const buckets = new Map();

function overBudget(key) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now - bucket.start > WINDOW_MS) {
    buckets.set(key, { start: now, count: 1 });
    return false;
  }
  bucket.count += 1;
  if (buckets.size > 5000) buckets.clear();
  return bucket.count > MAX_CALLS_PER_WINDOW;
}

const TOOLS = [
  {
    name: 'estimate_import_duty',
    title: 'Estimate an Egyptian import duty',
    description:
      'Estimate the Egyptian duty and VAT on a product from a tariff code or a product description. ' +
      'Answers with the tariff line, the charges it carries and the citation each was read from, or ' +
      'asks which of several lines is the product. A provisional estimate, not a customs decision.',
    inputSchema: {
      type: 'object',
      properties: {
        input: {
          type: 'string',
          description: 'A tariff code such as 8517130000, or a product description in words.',
        },
        invoice: { type: 'number', description: 'Invoice value, optional. Without it the answer carries the line and its rates, not an amount.' },
        currency: { type: 'string', description: 'ISO code for the invoice value, for example USD or EGP. Defaults to EGP.' },
      },
      required: ['input'],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'reference_rate',
    title: 'Reference exchange rate',
    description:
      'Read the reference exchange rate the site converts customs values with, including the date the ' +
      'publisher gives it and the publisher. Defaults to USD to EGP; with no base it lists the currencies.',
    inputSchema: {
      type: 'object',
      properties: {
        base: { type: 'string', description: 'Currency to convert from, for example USD.' },
        quote: { type: 'string', description: 'Currency to convert to. Defaults to EGP.' },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

const cors = (extra) => ({
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-session-id, authorization, last-event-id',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
  'access-control-max-age': '86400',
  'cache-control': 'no-store',
  ...extra,
});

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: cors({ 'content-type': 'application/json; charset=utf-8' }),
  });

const rpcError = (id, code, message, data) =>
  json({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message, ...(data ? { data } : {}) } });

const textResult = (value, isError = false) => ({
  content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
  ...(isError ? { isError: true } : {}),
});

// The Origin rule from the transport spec, for a public server: a browser client is
// welcome from any https origin, and a non-browser client sends no Origin at all. A
// plain-http origin is refused, which is the DNS-rebinding case the rule exists for.
function originAllowed(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return url.protocol === 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

async function callEstimate(args, origin) {
  const input = String((args && args.input) || '').trim();
  if (!input) return textResult('An input is required: a tariff code or a product description.', true);
  if (/^https?:\/\//i.test(input)) {
    return textResult(
      'Links are not accepted here. Give a tariff code or a product description; the site’s own page reads a link.',
      true);
  }
  const body = { input };
  if (args && typeof args.invoice === 'number' && Number.isFinite(args.invoice)) {
    body.value = {
      invoice: args.invoice,
      freight: 0,
      insurance: 0,
      currency: String(args.currency || 'EGP').toUpperCase().slice(0, 3),
    };
  }
  const response = await fetch(new URL('/api/customs/estimate', origin), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  const answer = await response.json().catch(() => null);
  if (!answer || answer.ok !== true) {
    const message = (answer && answer.error && (answer.error.message || answer.error.code)) || `the estimate route answered ${response.status}`;
    return textResult(message, true);
  }
  if (answer.needs_choice) {
    return textResult({
      needs_choice: true,
      message: answer.message,
      candidates: (answer.candidates || []).slice(0, 5).map((c) => ({
        code: c.code,
        description_ar: c.description_ar,
        duty: c.duty,
        vat: c.vat,
      })),
    });
  }
  // The money is in `estimate`, not in a `charges` key: customs_value, the components
  // that were applied and the landed total. A tool answer that carried the line but not
  // the amount would make the caller ask twice.
  const money = answer.estimate || null;
  return textResult({
    code: answer.line && answer.line.code,
    hs6: answer.line && answer.line.hs6,
    description_ar: answer.line && answer.line.description_ar,
    citation: answer.line && answer.line.citation,
    as_of: answer.as_of,
    provisional: answer.provisional === true,
    label: answer.label,
    headline: answer.headline || null,
    estimate: money
      ? {
          currency: money.currency,
          customs_value: money.customs_value,
          total_charges: money.total_charges,
          landed_total: money.landed_total,
          effective_percent_of_customs_value: money.effective_percent_of_customs_value,
          complete: money.complete,
          components: (money.components || []).map((c) => ({
            component: c.component,
            rate_text: c.rate_text,
            amount: c.amount,
            status: c.status,
          })),
        }
      : null,
    conditions: answer.conditions || null,
  });
}

async function callRate(args, origin) {
  const query = new URLSearchParams();
  if (args && args.base) query.set('base', String(args.base).toUpperCase().slice(0, 3));
  if (args && args.quote) query.set('quote', String(args.quote).toUpperCase().slice(0, 3));
  const url = new URL('/api/customs/fx', origin);
  url.search = query.toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
  const answer = await response.json().catch(() => null);
  if (!answer || answer.ok !== true) {
    const message = (answer && answer.error && (answer.error.message || answer.error.code)) || `the rate route answered ${response.status}`;
    return textResult(message, true);
  }
  return textResult({
    base: answer.base,
    quote: answer.quote,
    rate: answer.rate,
    as_of: answer.as_of,
    source: answer.source && answer.source.name,
    licence: answer.source && answer.source.licence,
    currencies: answer.currencies || undefined,
  });
}

export async function onRequest(context) {
  const { request } = context;
  const method = request.method.toUpperCase();
  const url = new URL(request.url);

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors({}) });
  }
  // The transport allows a server to offer no server-initiated stream; saying so with
  // 405 is the answer the spec asks for, rather than an open connection that never talks.
  if (method === 'GET') {
    return new Response(JSON.stringify({ error: 'no_stream', message: 'This endpoint answers POST only.' }), {
      status: 405,
      headers: cors({ 'content-type': 'application/json; charset=utf-8', allow: 'POST, OPTIONS' }),
    });
  }
  if (method === 'DELETE') {
    return new Response(null, { status: 405, headers: cors({ allow: 'POST, OPTIONS' }) });
  }
  if (method !== 'POST') {
    return new Response(null, { status: 405, headers: cors({ allow: 'POST, OPTIONS' }) });
  }
  if (!originAllowed(request)) {
    return json({ error: 'origin_not_allowed' }, 403);
  }

  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_BODY) return rpcError(null, -32600, 'Request body is too large.');

  let message;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return rpcError(null, -32600, 'Request body is too large.');
    message = JSON.parse(raw);
  } catch {
    return rpcError(null, -32700, 'Parse error: the body is not JSON.');
  }
  if (Array.isArray(message)) {
    // Batching was removed from the protocol in 2025-06-18 and this server does not
    // accept it in the older versions either; one message per request is the contract.
    return rpcError(null, -32600, 'Send one JSON-RPC message per request.');
  }
  if (!message || typeof message !== 'object' || typeof message.method !== 'string') {
    return rpcError(message && message.id, -32600, 'Invalid JSON-RPC message.');
  }

  const id = message.id;
  const params = message.params || {};
  const version = request.headers.get('mcp-protocol-version');

  // A notification carries no id: the client expects 202 and nothing else.
  if (id === undefined || id === null) {
    return new Response(null, { status: 202, headers: cors({}) });
  }
  if (version && !PROTOCOLS.includes(version)) {
    return rpcError(id, -32600, `Unsupported MCP-Protocol-Version: ${version}. This server speaks ${PROTOCOLS.join(', ')}.`);
  }

  switch (message.method) {
    case 'initialize': {
      const asked = params.protocolVersion;
      const agreed = PROTOCOLS.includes(asked) ? asked : LATEST;
      return json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: agreed,
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER,
          instructions:
            'Two read-only tools over the Atlas Workbench public customs data: estimate_import_duty and ' +
            'reference_rate. Estimates are provisional and carry the citation each charge was read from.',
        },
      });
    }
    case 'ping':
      return json({ jsonrpc: '2.0', id, result: {} });
    case 'tools/list':
      return json({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    case 'tools/call': {
      const name = params.name;
      const args = params.arguments || {};
      const ip = request.headers.get('cf-connecting-ip') || 'unknown';
      if (overBudget(ip)) {
        return json({
          jsonrpc: '2.0',
          id,
          result: textResult('Too many calls from this address in the last minute. Try again shortly.', true),
        });
      }
      try {
        if (name === 'estimate_import_duty') {
          return json({ jsonrpc: '2.0', id, result: await callEstimate(args, url.origin) });
        }
        if (name === 'reference_rate') {
          return json({ jsonrpc: '2.0', id, result: await callRate(args, url.origin) });
        }
        return rpcError(id, -32602, `Unknown tool: ${name}`);
      } catch (error) {
        const timedOut = error && (error.name === 'TimeoutError' || error.name === 'AbortError');
        return json({
          jsonrpc: '2.0',
          id,
          result: textResult(timedOut ? 'The route behind this tool did not answer in time.' : `The tool failed: ${error && error.message ? error.message : 'unknown error'}`, true),
        });
      }
    }
    default:
      return rpcError(id, -32601, `Method not found: ${message.method}`);
  }
}
