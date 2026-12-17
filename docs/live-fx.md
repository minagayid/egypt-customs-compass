# A live exchange rate, and what it is not

Mina's ask on 17 December: a currency conversion API so the rate is worked out
at the moment the order is worked out and refreshes, instead of being a number
somebody typed once. This page records the sources, what each one costs and
allows, how fresh the number can be, and the sentence the page has to say
beside it.

## What the page does

The customs value block carries a currency: EGP (the default), USD, EUR, GBP,
AUD, CAD, CNY, AED, SAR. Choose anything but EGP and the page asks this site's
own route, `GET /api/customs/fx?base=USD&quote=EGP`, which reads the rate
server-side. The line under the currency prints, in this order:

- the rate, `1 USD = 54.1531 EGP`;
- the publisher and the date the publisher gives the rate, `Central Bank of Egypt · 2026-12-17`;
- the time we read it, `read 17:59`;
- one sentence that stops the number reading as the rate a declaration uses:
  "A reference rate. A declaration uses the rate the authority sets on the day
  you declare, so the declared value can differ."

The invoice, freight and insurance are converted to EGP at that rate, and the
customs value is the converted sum. The estimate answer carries the same rate,
with the same date, in `fx`, and states it again in the assumptions, because the
figure beside the money is the one the money was worked out at.

If no rate can be read, nothing is converted: the page says so, and the estimate
is not sent. A foreign amount with a guessed rate is worse than no answer.

## The sources, in the order they are tried

| Order | Source | What it is | Key | Cadence | Licence |
| --- | --- | --- | --- | --- | --- |
| 1 | Frankfurter v2, `providers=cbe` | The Central Bank of Egypt's own published quote, read from Frankfurter | none | CBE publishes once a working day; Frankfurter caches for about 8 hours | Frankfurter is free and open source with no quotas; the rate is the central bank's |
| 2 | Frankfurter v2, blended | Frankfurter's blend of the 132 central banks it collects | none | as above | as above |
| 3 | `open.er-api.com` (ExchangeRate-API open access) | A daily table, 166 currencies | none | once a day, next update in the payload | Free open access: caching and display allowed, redistribution of the data not, attribution "Rates By Exchange Rate API" required |

Checked on 17 December 2026, from this machine and through the route:

- Frankfurter answers `https://api.frankfurter.dev/v2/rates?base=USD&quotes=EGP&providers=cbe`
  with `[{"date":"2026-12-17","base":"USD","quote":"EGP","rate":54.15305}]`, and
  `access-control-allow-origin: *` when an `Origin` header is sent.
- `api.frankfurter.app` is a 301 to `api.frankfurter.dev/v1/...`, and the v1
  path answers 404 for `?symbols=`. v2 is the path that works; the old host is
  kept as a redirect only.
- The ECB reference set (what Frankfurter used to be) has no EGP, so v1 was
  never usable for this page. v2 covers it from the Central Bank of Egypt, which
  is also the most defensible publisher for an Egyptian customs page.
- `open.er-api.com/v6/latest/USD` answers 200 with `access-control-allow-origin: *`,
  `cache-control: public, max-age=3600`, 166 rates including EGP 54.2019, stamped
  `Thu, 17 Dec 2026 00:02:32 +0000`, next update `Fri, 18 Dec 2026 00:26:22 +0000`.

Both answer from a Worker and from the browser. The page still asks only this
site: the CSP is `connect-src 'self' …`, and one origin means the rate can never
be something the browser was told to invent.

## How often it refreshes, honestly

The sources publish once a day. Nothing here can make a central bank publish
more often, so "refreshes continuously" is delivered as: the page asks every time
it converts, the answer is cached at the edge for one hour (`CACHE_SECONDS` in
`lib/customs/fx.mjs`), the browser may keep it for a minute, and the date the
publisher gives the rate is on screen next to it. A rate that is a day old says
it is a day old; it never claims to be the rate of this minute.

A failure is never cached. If every source is down, the route answers 503 and the
page says the value was not converted.

## The one caveat that has to stay

A declaration does not use a reference rate. The Egyptian Customs Authority sets
the rate that applies to a declaration, and the value declared is converted at
that rate on that day. So the number this page shows is a working figure, good
for seeing the size of the bill, and the declared value can differ. That sentence
is on screen, in the value block and again in the estimate's assumptions, in all
eight languages. It is the reason the engine refuses a foreign value with no
rate instead of picking one.

## Where the code is

- `lib/customs/fx.mjs` — the three sources, the validation, the edge cache.
- `functions/api/customs/fx.js` — `GET /api/customs/fx?base=USD&quote=EGP`.
- `functions/api/customs/estimate.js` — passes the same cached resolver into the
  engine, so the rate the page shows and the rate the answer used are one read.
- `lib/customs/handler.mjs` — converts the value, or refuses with `fx_unavailable`.
- `lib/customs/estimate.mjs` — states the rate in the assumptions and returns `fx`.
- `atlas-pages/customs.js` — the currency, the rate line, the conversion.
- `tests/customs-fx.test.mjs` — the sources, the fallback, the cache, and the money.
