// GET /api/customs/fx?base=USD&quote=EGP
//
// The reference rate the page converts a foreign invoice into EGP with, read
// from a key-free source when the request arrives and cached at the edge for an
// hour. The answer carries the rate, the date the publisher gives it, the
// publisher, and its licence, because the page prints all of them: a rate with
// no date on screen is a number nobody can check.
//
//   { "ok": true, "base": "USD", "quote": "EGP", "rate": 54.15305,
//     "as_of": "2026-12-17", "fetched_at": "2026-12-17T15:20:01.000Z",
//     "source": { "name": "Central Bank of Egypt (Frankfurter)", "url": "...",
//                 "licence": "..." }, "cached": false }
//
// Nothing is stored beyond that one-hour cache entry, and no request carries a
// value from the page.

import { createFxResolver, CURRENCIES, CACHE_SECONDS } from '../../../lib/customs/fx.mjs';

const resolveFx = createFxResolver();

const json = (body, status = 200) => new Response(JSON.stringify(body, null, 2), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    // The rate is already cached at the edge; the browser may keep it for a
    // minute so a second estimate does not wait on it, and no longer.
    'cache-control': 'public, max-age=60',
    'x-content-type-options': 'nosniff',
  },
});

// Kept separate from the handler so a test can drive it without a network.
export async function handleFx(request, resolve) {
  const url = new URL(request.url);
  const base = String(url.searchParams.get('base') || '').trim().toUpperCase();
  const quote = String(url.searchParams.get('quote') || 'EGP').trim().toUpperCase();

  if (!base) {
    return json({
      ok: true,
      currencies: CURRENCIES,
      quote: 'EGP',
      default: { base: 'USD', quote: 'EGP' },
      cache_seconds: CACHE_SECONDS,
      note: 'ask for ?base=USD&quote=EGP; the rate is a reference rate, read when you ask',
    });
  }

  const got = await resolve(base, quote, url.origin);
  if (!got.ok) return json(got, got.error && got.error.code === 'fx_unavailable' ? 503 : 400);
  return json({ ...got, cache_seconds: CACHE_SECONDS });
}

export async function onRequestGet({ request }) {
  return handleFx(request, resolveFx);
}
