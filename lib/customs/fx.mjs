// A reference exchange rate for one pair, read live, never typed in.
//
// Why this is a module and not a number kept somewhere: a rate typed once goes
// stale without saying so. The page asks for the rate when the person asks for
// an estimate, and the answer carries the rate, the date it belongs to, the
// publisher it came from and the licence it is reused under, so the page can
// print all four instead of printing a number with no age.
//
// Sources, tried in this order, every one of them key-free and card-free:
//   1. Frankfurter, scoped to the Central Bank of Egypt's own quotes.
//   2. Frankfurter blended across the central banks it collects (132 of them).
//   3. ExchangeRate-API's open access endpoint, which asks for attribution.
// If none answers there is no rate: the caller gets an error and the page says
// the value was not converted. A rate is never invented, and a stale rate is
// never passed off as today's.

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'AUD', 'CAD', 'CNY', 'AED', 'SAR'];

export const CACHE_SECONDS = 3600;

const PAIR = /^[A-Z]{3}$/;

const SOURCES = [
  {
    id: 'frankfurter-cbe',
    name: 'Central Bank of Egypt',
    url: (base, quote) => `https://api.frankfurter.dev/v2/rates?base=${base}&quotes=${quote}&providers=cbe`,
    licence: 'Frankfurter is free and open source with no key. The rate is the Central Bank of Egypt\u2019s own published quote, read from Frankfurter.',
    read: (body) => {
      const row = Array.isArray(body) ? body[0] : null;
      if (!row || !(Number(row.rate) > 0)) return null;
      return { rate: Number(row.rate), as_of: String(row.date || '') };
    },
  },
  {
    id: 'frankfurter-blend',
    name: 'Frankfurter central bank blend',
    url: (base, quote) => `https://api.frankfurter.dev/v2/rates?base=${base}&quotes=${quote}`,
    licence: 'Frankfurter is free and open source with no key. The rate is a blend of the central bank quotes it collects, and the date it carries is the date of the observation.',
    read: (body) => {
      const row = Array.isArray(body) ? body[0] : null;
      if (!row || !(Number(row.rate) > 0)) return null;
      return { rate: Number(row.rate), as_of: String(row.date || '') };
    },
  },
  {
    id: 'er-api',
    name: 'ExchangeRate-API',
    url: (base) => `https://open.er-api.com/v6/latest/${base}`,
    licence: 'Free and open access, no key. Their terms permit caching and display with the attribution "Rates By Exchange Rate API", and forbid redistribution of the data itself.',
    attribution: { text: 'Rates By Exchange Rate API', url: 'https://www.exchangerate-api.com' },
    read: (body, base, quote) => {
      if (!body || body.result !== 'success' || !body.rates) return null;
      const rate = Number(body.rates[quote]);
      if (!(rate > 0)) return null;
      const stamp = String(body.time_last_update_utc || '');
      const at = Date.parse(stamp);
      const as_of = Number.isFinite(at) ? new Date(at).toISOString().slice(0, 10) : '';
      return { rate, as_of };
    },
  },
];

function withTimeout(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const ctl = new AbortController();
  setTimeout(() => ctl.abort(), ms);
  return ctl.signal;
}

// Resolve one pair. `quote` is the currency the answer is wanted in, which for
// this page is always EGP.
export async function resolveRate(base, quote, opts = {}) {
  const b = String(base || '').trim().toUpperCase();
  const q = String(quote || 'EGP').trim().toUpperCase();
  if (!PAIR.test(b) || !PAIR.test(q) || b === q) {
    return { ok: false, error: { code: 'fx_bad_pair', message: 'a rate needs two different three-letter currency codes' } };
  }
  if (q !== 'EGP') {
    return { ok: false, error: { code: 'fx_quote_not_supported', message: 'the page works out a customs value in EGP, so EGP is the only currency it converts into' } };
  }
  if (!CURRENCIES.includes(b)) {
    return { ok: false, error: { code: 'fx_currency_not_supported', message: `${b} is not one of the currencies this page converts`, currencies: CURRENCIES } };
  }

  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) return { ok: false, error: { code: 'fx_unavailable', message: 'no way to reach a rate source here' } };

  const tried = [];
  for (const source of SOURCES) {
    try {
      const res = await fetchImpl(source.url(b, q), {
        headers: { accept: 'application/json' },
        signal: withTimeout(opts.timeoutMs || 4000),
      });
      if (!res || !res.ok) { tried.push(`${source.id}: HTTP ${res ? res.status : 'no response'}`); continue; }
      const got = source.read(await res.json(), b, q);
      if (!got || !(got.rate > 0)) { tried.push(`${source.id}: no rate for ${b}/${q}`); continue; }
      return {
        ok: true,
        base: b,
        quote: q,
        rate: got.rate,
        as_of: got.as_of || '',
        fetched_at: new Date().toISOString(),
        source: {
          id: source.id,
          name: source.name,
          url: source.url(b, q),
          licence: source.licence,
          attribution: source.attribution || null,
        },
        fallback: source.id !== SOURCES[0].id,
        tried,
      };
    } catch (e) {
      tried.push(`${source.id}: ${e && e.message ? e.message : 'no answer'}`);
    }
  }
  return {
    ok: false,
    error: {
      code: 'fx_unavailable',
      message: 'no reference rate source answered, so nothing was converted',
      tried,
    },
  };
}

// One resolver per isolate, sharing the edge cache between the rate route and
// the estimate route so the number the page shows before submitting is the
// number the estimate used.
export function createFxResolver({ cacheStore, fetchImpl, timeoutMs } = {}) {
  const store = cacheStore !== undefined
    ? cacheStore
    : (typeof caches !== 'undefined' && caches && caches.default ? caches.default : null);

  return async function resolve(base, quote, keyOrigin) {
    const b = String(base || '').trim().toUpperCase();
    const q = String(quote || 'EGP').trim().toUpperCase();
    // The cache key sits on the site's own origin: the edge cache only takes
    // keys it recognises, and a key built from a made-up host is refused.
    const origin = String(keyOrigin || 'https://fx.internal').replace(/\/$/, '');
    const key = new Request(`${origin}/api/customs/fx?base=${b}&quote=${q}`, { method: 'GET' });
    if (store) {
      try {
        const hit = await store.match(key);
        if (hit) {
          const body = await hit.json();
          return { ...body, cached: true };
        }
      } catch (e) { /* a cache that cannot be read is not a reason to fail the rate */ }
    }
    const got = await resolveRate(b, q, { fetchImpl, timeoutMs });
    if (got.ok && store) {
      try {
        await store.put(key, new Response(JSON.stringify(got), {
          headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${CACHE_SECONDS}` },
        }));
      } catch (e) { /* same: the answer stands without a cache */ }
    }
    return { ...got, cached: false };
  };
}
