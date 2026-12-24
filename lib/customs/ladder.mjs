// The cheapest ladder that reads a product link, and the block that shows what
// was read.
//
// Mina's ask: paste a link from Alibaba, AliExpress, Temu or Amazon, and the
// page reads the item, resolves the line, and gives the customs and tax value.
// The four sites answer differently, so the reader is a ladder, cheapest rung
// first, and it stops at the first rung that returns a real item:
//
//   1. plain fetch        one request, no key. Works on ordinary shops.
//   2. free text reader   r.jina.ai, no key, small free rate. Reads Amazon,
//                         which refuses a plain fetch from a datacenter address.
//   3. browser render     Cloudflare Browser Rendering, free at 10
//                         browser-minutes a day (about 100 to 200 reads). The
//                         only rung that gets past AliExpress and Alibaba.
//
// When no rung reads the page, nothing is classified. The answer says which
// rungs were tried, what each returned, and asks for the title and price the
// person can see on the page. That is the fallback the handoff agreed with main:
// a wrong read is worse than an honest question.

import { fetchProductPage, readPage, checkUrl } from './extract.mjs';

export const RUNGS = [
  { id: 'plain', label: 'plain fetch', cost: 'one request, no key' },
  { id: 'reader', label: 'free text reader', cost: 'free tier, no key' },
  { id: 'browser', label: 'browser render', cost: 'the free 10 browser-minutes a day' },
];

const SITE_HINTS = {
  'amazon.com': 'Amazon answers a plain fetch with a robot check; the free reader reads it.',
  'aliexpress.com': 'AliExpress answers with its security check; only a real browser gets past it.',
  'alibaba.com': 'Alibaba answers with a captcha; only a real browser gets past it.',
  'temu.com': 'Temu has returned no product data to any rung so far.',
};

export function siteHint(url) {
  try {
    const h = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    for (const k of Object.keys(SITE_HINTS)) if (h === k || h.endsWith(`.${k}`)) return SITE_HINTS[k];
  } catch { /* not a url */ }
  return null;
}

// ---- the day's browser budget ----------------------------------------------
// Browser Rendering is free up to 10 browser-minutes a day. The counter lives in
// KV when the deployment has it, and in memory otherwise (which only covers one
// isolate, so the KV store is the honest place for it).
export function createBudget({ kv = null, limitMinutes = 10, now = () => new Date(), memory = new Map() } = {}) {
  const dayKey = () => `browser-minutes:${now().toISOString().slice(0, 10)}`;
  return {
    async remaining() {
      let used = 0;
      if (kv && typeof kv.get === 'function') used = Number(await kv.get(dayKey())) || 0;
      else used = Number(memory.get(dayKey())) || 0;
      return { limit: limitMinutes, used, left: Math.max(0, limitMinutes - used), shared: Boolean(kv) };
    },
    async charge(minutes) {
      const m = Number(minutes) || 0;
      if (!m) return;
      let used = 0;
      if (kv && typeof kv.get === 'function') {
        used = Number(await kv.get(dayKey())) || 0;
        if (typeof kv.put === 'function') await kv.put(dayKey(), String(used + m));
      } else {
        used = Number(memory.get(dayKey())) || 0;
        memory.set(dayKey(), used + m);
      }
    },
  };
}

// ---- the ladder ------------------------------------------------------------
// Each rung is a function (url) -> { ok, outcome, page?, reason?, minutes? }.
// They are injectable so the ladder can be tested without a network, which is
// how the rung order and the gate are checked.

/* A rung that comes back with a title and nothing else has not read the item.
   A title is the site's name as often as the product's: "Headphones - Wikipedia"
   was classified from the word "wikipedia". So the ladder moves on to the next
   rung, and when no rung does better the answer asks for the words instead of
   classifying a site name. A price counts as content, because some shop pages
   print a title and a price and nothing else. */
export function thinRead(page) {
  if (!page) return true;
  if (page.price) return false;
  const text = String(page.text || '').trim();
  const name = String(page.title || '').trim();
  const body = name && text.startsWith(name) ? text.slice(name.length) : text;
  return body.replace(/^[.\s]+/, '').length < 12;
}
export function createLadder({ plain = fetchProductPage, reader = fetchViaReader, browser = fetchViaBrowser, budget = null } = {}) {
  return async function readLink(rawUrl, opts = {}) {
    const check = checkUrl(rawUrl);
    if (!check.ok) return { ok: false, error: { code: 'link_not_read', message: check.reason, url: rawUrl, tried: [] } };
    const url = check.url.toString();
    const tried = [];
    const hint = siteHint(url);

    const attempt = async (id, fn, note) => {
      const started = Date.now();
      let out;
      try {
        out = await fn(url);
      } catch (e) {
        out = { ok: false, outcome: 'failed', reason: e && e.message ? 'the reader failed' : 'the reader failed' };
      }
      const rung = RUNGS.find((r) => r.id === id);
      tried.push({
        rung: id,
        label: rung.label,
        outcome: out.outcome || (out.ok ? 'read' : 'failed'),
        reason: out.reason || null,
        ...(note ? { note } : {}),
        ms: Date.now() - started,
        ...(out.minutes != null ? { browser_minutes: Number(out.minutes.toFixed(2)) } : {}),
      });
      return out;
    };

    // 1. plain
    let out = await attempt('plain', plain);
    if (out.ok && !thinRead(out.page)) return { ok: true, page: { ...normalizePrice(out.page), via: 'plain' }, tried, hint };
    if (out.ok) tried[tried.length - 1].outcome = 'title_only';

    // 2. the free reader, in HTML first and then as text, because a rendered
    //    page sometimes arrives as markdown even when HTML is asked for.
    out = await attempt('reader', (u) => reader(u, { format: 'html' }));
    if (!out.ok) out = await attempt('reader', (u) => reader(u, { format: 'markdown' }), 'asked for the page as text');
    if (out.ok && !thinRead(out.page)) return { ok: true, page: { ...normalizePrice(out.page), via: 'reader' }, tried, hint };
    if (out.ok) tried[tried.length - 1].outcome = 'title_only';

    // 3. the browser, only when one is configured and the day has allowance
    if (!opts.browser && !browser) {
      tried.push({ rung: 'browser', label: 'browser render', outcome: 'not_configured', reason: 'no browser is configured for this deployment' });
    } else if (budget) {
      const left = await budget.remaining();
      if (left.left < 0.25) {
        tried.push({
          rung: 'browser', label: 'browser render', outcome: 'budget_exhausted',
          reason: `the free browser allowance for today is used (${left.used.toFixed(1)} of ${left.limit} minutes)`,
        });
      } else {
        const bout = await attempt('browser', (u) => browser(u));
        if (bout.ok) {
          if (bout.minutes != null) await budget.charge(bout.minutes);
          if (!thinRead(bout.page)) return { ok: true, page: { ...normalizePrice(bout.page), via: 'browser' }, tried, hint };
          tried[tried.length - 1].outcome = 'title_only';
        }
        if (bout.minutes != null) await budget.charge(bout.minutes);
      }
    } else {
      const bout = await attempt('browser', (u) => browser(u));
      if (bout.ok) {
        if (!thinRead(bout.page)) return { ok: true, page: { ...normalizePrice(bout.page), via: 'browser' }, tried, hint };
        tried[tried.length - 1].outcome = 'title_only';
      }
    }

    return {
      ok: false,
      tried,
      error: {
        code: 'link_not_read',
        message: 'the item on that link could not be read',
        url,
        tried,
        ...(hint ? { site_note: hint } : {}),
        needs: 'paste the item title and the price you see on the page, and the country it ships from; the line is worked out from those words, and the answer shows which words it used',
      },
    };
  };
}

// A page reader may hand back a price as text with a separate currency (the
// repo's readPage does) or as a structured object. One shape leaves the ladder.
export function normalizePrice(page) {
  const p = page && page.price;
  if (!p) return page ? { ...page, price: null } : page;
  if (typeof p === 'object') return page;
  const text = String(p);
  const amount = Number(text.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return { ...page, price: null };
  const symbol = text.replace(/[\d.,\s]+/g, '').trim();
  const c = page.currency
    ? { currency: String(page.currency).toUpperCase(), from: 'the page' }
    : currencyOf(symbol, hostOf(page.url));
  return {
    ...page,
    price: {
      amount,
      as_printed: text,
      currency: c.currency || null,
      currency_from: c.from || null,
      basis: page.price_source || null,
      ...(c.note ? { note: c.note } : {}),
    },
  };
}

// ---- what was read ---------------------------------------------------------
// The block beside the answer. It exists so a wrong read is visible: the title
// the line came from, the price and the currency, which rung read it, and the
// exact words the classifier was given. It is not decoration; it is the thing
// the person corrects.
const RUNG_LABEL = {
  plain: 'read from the page by a plain fetch',
  reader: 'read from the page by the free reader',
  browser: 'read from the page in a browser',
  typed: 'you typed it, the page was not read',
  photo: 'read from your photograph',
  code: 'you gave the code',
  text: 'you described it',
};

export function readBlock({ kind, page, tried, typed, url }) {
  if (kind === 'code') {
    return { kind, source: RUNG_LABEL.code, title: null, price: null, words_used: null, check: 'The code you gave is the line. If it is the wrong code, the duty is wrong.' };
  }
  if (kind === 'text') {
    return { kind, source: RUNG_LABEL.text, title: null, price: null, words_used: typed || null, check: 'The line was matched from these words. If they describe a different product, the line is wrong.' };
  }
  if (kind === 'image') {
    return { kind, source: RUNG_LABEL.photo, title: null, price: null, words_used: typed || null, check: 'The line was matched from this description of your photograph. Check that it is the right product.' };
  }

  const via = page && page.via ? page.via : null;
  const price = page && page.price ? page.price : null;
  const missing = [];
  if (!price && page && page.price_ambiguous) missing.push(`the page prints ${page.price_ambiguous.count} different prices and none is marked as the price of the item`);
  else if (!price) missing.push('the page prints no price');
  else if (!price.currency) missing.push('the price currency is not stated on the page');
  else if (price.currency !== 'EGP') missing.push(`the price is in ${price.currency}, not EGP`);

  return {
    kind: 'link',
    /* When the page was read. The answer says what was read, so it has to be
       able to say when: a page changes and a title read last week is not the
       title the line was matched from today. */
    at: new Date().toISOString(),
    source: via ? RUNG_LABEL[via] : (typed ? RUNG_LABEL.typed : null),
    url: (page && page.url) || url || null,
    site: (page && page.site) || null,
    title: (page && page.title) || null,
    brand: (page && page.brand) || null,
    price: price ? {
      as_printed: price.as_printed,
      amount: price.amount,
      currency: price.currency,
      currency_from: price.currency_from || null,
      basis: page.price_source || null,
      ...(price.currency_note ? { note: price.currency_note } : {}),
    } : null,
    words_used: (page && page.text) || typed || null,
    missing,
    tried: (tried || []).map((t) => ({ rung: t.rung, outcome: t.outcome, ...(t.reason ? { reason: t.reason } : {}) })),
    check: 'This is what the line was worked out from. If the title is not your item, paste the title from the page and it will be read again.',
  };
}


// ---- reading a page through a service --------------------------------------
// Kept here rather than in extract.mjs so the repo's own page reader is not
// replaced: this file adds rungs, it does not change the first one.

const MAX_BYTES = 4 * 1024 * 1024;

const CHALLENGE_MARKERS = [
  [/_____tmd_____|\/punish\?x5secdata/i, 'AliExpress security check'],
  [/<title>\s*just a moment/i, 'Cloudflare check'],
  [/cf-browser-verification|cf_chl_opt|challenge-platform/i, 'Cloudflare check'],
  [/enter the characters you see below|api-services-support@amazon/i, 'Amazon robot check'],
  [/type the characters you see in this image/i, 'Captcha'],
  [/please verify you are a human|are you a robot|verify you are human/i, 'Human check'],
  [/click the button below to continue shopping/i, 'Amazon continue page'],
  [/access denied|request blocked|you have been blocked/i, 'Access denied'],
  [/enable javascript and cookies to continue/i, 'JavaScript wall'],
];

function detectChallenge(html) {
  const head = String(html || '').slice(0, 200000);
  for (const [re, name] of CHALLENGE_MARKERS) if (re.test(head)) return name;
  return null;
}

function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
}

const CURRENCY_BY_TLD = {
  'amazon.com': 'USD', 'amazon.co.uk': 'GBP', 'amazon.de': 'EUR', 'amazon.fr': 'EUR',
  'amazon.it': 'EUR', 'amazon.es': 'EUR', 'amazon.nl': 'EUR', 'amazon.eg': 'EGP',
  'amazon.ae': 'AED', 'amazon.sa': 'SAR', 'amazon.in': 'INR', 'amazon.co.jp': 'JPY',
  'amazon.ca': 'CAD', 'amazon.com.au': 'AUD', 'amazon.com.mx': 'MXN',
  'aliexpress.com': 'USD', 'alibaba.com': 'USD', 'temu.com': 'USD',
  'ebay.com': 'USD', 'etsy.com': 'USD', 'walmart.com': 'USD', 'target.com': 'USD',
  'uniqlo.com': 'USD', 'allbirds.com': 'USD', 'shein.com': 'USD',
};

const SYMBOL_CURRENCY = {
  '€': 'EUR', '£': 'GBP', '¥': null, '₹': 'INR', '₺': 'TRY', '₽': 'RUB',
  'ج.م': 'EGP', 'جنيه': 'EGP', 'EGP': 'EGP', 'د.إ': 'AED', '﷼': 'SAR', 'ر.س': 'SAR',
};

function siteCurrency(host) {
  if (!host) return null;
  const parts = host.split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts.slice(i).join('.');
    if (CURRENCY_BY_TLD[key]) return CURRENCY_BY_TLD[key];
  }
  return null;
}

export function currencyOf(symbol, host) {
  const s = String(symbol || '').trim();
  if (!s) return { currency: siteCurrency(host), from: siteCurrency(host) ? 'site domain' : null };
  if (SYMBOL_CURRENCY[s] === null) return { currency: null, from: null, note: `the page prints ${s}, which is more than one currency` };
  if (SYMBOL_CURRENCY[s]) return { currency: SYMBOL_CURRENCY[s], from: 'the symbol on the page' };
  if (s === '$') {
    const bySite = siteCurrency(host);
    if (bySite && ['USD', 'CAD', 'AUD', 'MXN', 'SGD', 'HKD', 'NZD'].includes(bySite)) {
      return { currency: bySite, from: 'the $ sign and the site domain' };
    }
    return { currency: null, from: null, note: 'the page prints $ and the site does not say which dollar' };
  }
  return { currency: siteCurrency(host), from: siteCurrency(host) ? 'site domain' : null };
}

const MONEY = /(?:US\s*\$|EGP|AED|SAR|£|€|\$|¥|₹|₺)\s?([\d][\d.,\s]{0,14}\d|\d)/;

function moneyFrom(text) {
  const m = MONEY.exec(String(text || ''));
  if (!m) return null;
  const symbol = m[0].replace(/[\d.,\s]+$/, '').trim();
  const amount = Number(m[1].replace(/[,\s]/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, symbol, as_printed: String(m[0]).trim() };
}

// The reader's markdown: a header block it writes itself, then the page. The
// header is the reader's, not the page's: a title of "URL Source: https://…" is
// scaffolding, and accepting it would classify a challenge page as a product.
const HEADER_FIELDS = /^(?:Title|URL Source|Published Time|Warning|Markdown Content|Description):/i;

export function readMarkdown(body, url) {
  const host = hostOf(url);
  const text = String(body || '');
  const cut = text.indexOf('Markdown Content:');
  const header = text.slice(0, cut >= 0 ? cut : 2000);
  const title = (/^Title:\s*(.+)$/m.exec(header) || [])[1] || '';
  const warned = /^Warning:.*(?:error|not found|blocked)/im.test(header);
  const content = (cut >= 0 ? text.slice(cut + 17) : text)
    .split('\n').filter((l) => !HEADER_FIELDS.test(l.trim())).join('\n');
  const scaffolding = !title || /^URL Source:/i.test(title) || /^https?:\/\//i.test(title) || warned;
  const challenge = scaffolding ? 'reader header' : (detectChallenge(content) || detectChallenge(title));
  const price = moneyFrom(content);
  const c = price ? currencyOf(price.symbol, host) : { currency: siteCurrency(host) };
  const desc = content.replace(/\s+/g, ' ').trim().slice(0, 900);
  return {
    url, site: host,
    title: scaffolding ? '' : title,
    brand: '',
    description: desc,
    price: price ? { amount: price.amount, as_printed: price.as_printed, currency: c.currency || null, currency_from: c.from || null, ...(c.note ? { note: c.note } : {}) } : null,
    price_source: price ? 'the page text' : null,
    challenge,
    text: [title, desc].filter(Boolean).join('. '),
    readable: Boolean(!scaffolding && title && title.length > 7 && (desc.length > 20 || price)),
  };
}

// The gate every rung's result goes through. A page that carries nothing is
// never classified from: it returns a reason the caller can show.
export function usable(page) {
  if (!page) return { ok: false, outcome: 'empty', why: 'nothing was read from the page' };
  if (page.challenge === 'reader header') return { ok: false, outcome: 'no_title', why: "what came back was the reader's own header, not the page" };
  if (page.challenge) return { ok: false, outcome: 'challenge_page', why: `the site answered with its ${String(page.challenge).replace(/\s+page$/, '')} page, not the item` };
  const title = String(page.title || '').trim();
  if (!title) return { ok: false, outcome: 'no_title', why: 'the page carries no product title' };
  if (/^URL Source:|^https?:\/\//i.test(title)) return { ok: false, outcome: 'no_title', why: "what came back was the reader's own header, not the page" };
  if (title.length < 8) return { ok: false, outcome: 'no_title', why: `the page's title is "${title}", which is the site's name, not an item` };
  if (!page.description && !page.price) return { ok: false, outcome: 'no_product_summary', why: 'the page carries no description and no price' };
  return { ok: true, outcome: 'read' };
}

// The free reader: a public service that fetches with a real browser. No key, a
// small free rate, and the second rung because it costs nothing but a request.
export const READER_BASE = 'https://r.jina.ai/';

export async function fetchViaReader(rawUrl, { base = READER_BASE, format = 'html' } = {}) {
  const check = checkUrl(rawUrl);
  if (!check.ok) return { ok: false, outcome: 'not_a_url', reason: check.reason };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(`${base}${check.url.toString()}`, {
      signal: controller.signal,
      headers: { 'x-return-format': format, accept: format === 'html' ? 'text/html' : 'text/plain', 'x-timeout': '15' },
    });
    if (!res.ok) return { ok: false, outcome: 'http_error', reason: `the reader answered HTTP ${res.status}`, status: res.status };
    const body = await res.text();
    if (body.length > MAX_BYTES) return { ok: false, outcome: 'too_large', reason: 'the page is too large to read' };
    const page = (format === 'markdown' || !/<html|<meta|<title/i.test(body.slice(0, 2000)))
      ? readMarkdown(body, check.url.toString())
      : readPage(body, check.url.toString());
    const gate = usable(page);
    if (!gate.ok) return { ok: false, outcome: gate.outcome, reason: gate.why, page };
    return { ok: true, outcome: 'read', page };
  } catch (e) {
    const aborted = e && e.name === 'AbortError';
    return { ok: false, outcome: aborted ? 'timeout' : 'unreachable', reason: aborted ? 'the reader took too long' : 'the reader could not be reached' };
  } finally {
    clearTimeout(timer);
  }
}

// The browser: Cloudflare Browser Rendering's REST endpoint. Last rung because it
// is the only one that spends the day's free allowance.
export const BROWSER_BASE = 'https://api.cloudflare.com/client/v4';

export async function fetchViaBrowser(rawUrl, { accountId, token, base = BROWSER_BASE, timeoutMs = 30000 } = {}) {
  const check = checkUrl(rawUrl);
  if (!check.ok) return { ok: false, outcome: 'not_a_url', reason: check.reason };
  if (!accountId || !token) return { ok: false, outcome: 'not_configured', reason: 'no browser is configured for this deployment' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const res = await fetch(`${base}/accounts/${accountId}/browser-rendering/content`, {
      method: 'POST',
      signal: controller.signal,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ url: check.url.toString(), gotoOptions: { waitUntil: 'domcontentloaded', timeout: 20000 } }),
    });
    const minutes = Math.max(0.1, (Date.now() - started) / 60000);
    if (!res.ok) return { ok: false, outcome: 'http_error', reason: `the browser answered HTTP ${res.status}`, status: res.status, minutes };
    const body = await res.text();
    let html = body;
    if (/^\s*\{/.test(body)) {
      try {
        const parsed = JSON.parse(body);
        if (parsed && parsed.success === false) return { ok: false, outcome: 'browser_error', reason: 'the browser could not load the page', minutes };
        html = (parsed && parsed.result) || '';
        if (html && typeof html === 'object') html = html.content || '';
      } catch { /* the endpoint answered HTML directly */ }
    }
    if (!html || typeof html !== 'string') return { ok: false, outcome: 'empty', reason: 'the browser returned nothing', minutes };
    const page = readPage(html, check.url.toString());
    const gate = usable(page);
    if (!gate.ok) return { ok: false, outcome: gate.outcome, reason: gate.why, page, minutes };
    return { ok: true, outcome: 'read', page, minutes };
  } catch (e) {
    const aborted = e && e.name === 'AbortError';
    return { ok: false, outcome: aborted ? 'timeout' : 'unreachable', reason: aborted ? 'the browser took too long' : 'the browser could not be reached', minutes: Math.max(0.1, (Date.now() - started) / 60000) };
  } finally {
    clearTimeout(timer);
  }
}
