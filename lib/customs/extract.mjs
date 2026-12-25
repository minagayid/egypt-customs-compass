// Reads a product page into the words a classifier can use.
//
// Most shop pages carry their own summary in OpenGraph tags or in a Product
// JSON-LD block, which is what this reads. Nothing here is trusted: the page is
// outside content, used only as a description of a product. A page that answers
// with a challenge page (AliExpress does this to datacenter addresses) yields
// nothing, and the caller says so rather than guessing.

const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 8000;

function privateHost(host) {
  const h = host.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h === '0.0.0.0') return true;
  if (/^(10|127)\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) return true;
  if (/^\[/.test(h)) return true;
  return false;
}

export function checkUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch { return { ok: false, reason: 'not a URL' }; }
  if (!/^https?:$/.test(u.protocol)) return { ok: false, reason: 'only http and https links are read' };
  if (privateHost(u.hostname)) return { ok: false, reason: 'that address is not reachable from here' };
  return { ok: true, url: u };
}

const decode = (s) => String(s || '')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ').trim();

function meta(html, name) {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${name}["']`, 'i'),
  ];
  for (const re of patterns) {
    const m = re.exec(html);
    if (m) return decode(m[1]);
  }
  return '';
}

function jsonLdProduct(html) {
  const out = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    let data;
    try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const items = Array.isArray(data) ? data : (data['@graph'] || [data]);
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const types = [].concat(item['@type'] || []);
      if (types.some((t) => /product/i.test(t))) out.push(item);
    }
  }
  return out[0] || null;
}

/* Amazon prints neither OpenGraph nor Product JSON-LD in the HTML a reader
   returns, and its price sits in its own markup. The price the page presents as
   the one being bought wins; a struck-through "was" price never does. When the
   markup offers several different prices and nothing marks one as the price of
   the item, this returns ambiguous rather than picking one: a wrong price in the
   read block is worse than a blank, because the block exists so the reader can
   check the read. */
export function amazonPrice(html) {
  const start = html.search(/id="(?:corePrice_feature_div|corePriceDisplay_desktop_feature_div|corePrice_desktop)"/i);
  if (start < 0) return null;
  const region = html.slice(start, start + 40000);
  const pay = /apex-pricetopay-value[\s\S]{0,400}?a-offscreen">([^<]{1,24})</i.exec(region);
  if (pay) return { as_printed: decode(pay[1]), selector: '#corePrice .apex-pricetopay-value .a-offscreen' };
  const re = /class="a-price([^"]*)"[\s\S]{0,300}?a-offscreen">([^<]{1,24})</gi;
  const found = [];
  let m;
  while ((m = re.exec(region))) {
    // a-text-price is Amazon's struck-through list price ("was"), not the price.
    if (/a-text-price/.test(m[1])) continue;
    found.push(decode(m[2]));
  }
  const distinct = [...new Set(found)];
  if (distinct.length === 1) return { as_printed: distinct[0], selector: '#corePrice .a-price:not(.a-text-price) .a-offscreen' };
  if (distinct.length > 1) {
    return { ambiguous: true, count: distinct.length, prices: distinct.slice(0, 4), selector: '#corePrice .a-price:not(.a-text-price) .a-offscreen' };
  }
  return null;
}

export function readPage(html, url) {
  const product = jsonLdProduct(html);
  const title = meta(html, 'og:title') || meta(html, 'twitter:title') || decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1]);
  const desc = meta(html, 'og:description') || meta(html, 'description') || meta(html, 'twitter:description');
  const ldName = product && typeof product.name === 'string' ? decode(product.name) : '';
  const ldDesc = product && typeof product.description === 'string' ? decode(product.description) : '';
  const brand = (product && product.brand && (product.brand.name || product.brand)) || meta(html, 'og:site_name') || '';
  /* A product data block may carry one offer, or one offer per variant. Reading offers[0] and
     presenting it as the page's price is how an importer prices duty on the smallest size or the
     cheapest pack with nothing on the screen saying so. When the variants print different numbers
     the page has no single price, and it says that instead of picking one; one offer, or variants
     that all print the same number, is still a price. */
  const offers = (product && product.offers) || null;
  const offerList = Array.isArray(offers) ? offers : (offers ? [offers] : []);
  const offerPrice = (o) => (o && (o.price != null ? o.price : (o.priceSpecification && o.priceSpecification.price)));
  const offerCurrency = (o) => (o && (o.priceCurrency || (o.priceSpecification && o.priceSpecification.priceCurrency)));
  const printed = offerList.map(offerPrice).filter((v) => v != null && v !== '');
  const distinctPrices = [...new Set(printed.map((v) => String(v)))];
  const variantCount = Array.isArray(offers) ? offerList.length : 0;
  let price = '';
  let currency = offerList.map(offerCurrency).find(Boolean) || meta(html, 'product:price:currency') || '';
  let priceSource = null;
  let priceAmbiguous = null;
  if (distinctPrices.length === 1) {
    price = distinctPrices[0];
    priceSource = variantCount > 1
      ? `the product data block on the page, where all ${variantCount} variants print the same price`
      : 'the product data block on the page';
  } else if (distinctPrices.length > 1) {
    priceAmbiguous = {
      ambiguous: true,
      count: distinctPrices.length,
      prices: distinctPrices.slice(0, 4),
      selector: `the product data block, which lists ${variantCount} variants at different prices`,
    };
    priceSource = priceAmbiguous.selector;
  }
  if (!price && !priceAmbiguous) {
    price = meta(html, 'product:price:amount') || '';
    if (price) priceSource = 'the page tag';
  }
  if (!price && !priceAmbiguous) {
    const a = amazonPrice(html);
    if (a && a.as_printed) { price = a.as_printed; priceSource = a.selector; }
    else if (a && a.ambiguous) { priceAmbiguous = a; priceSource = a.selector; }
  }

  const name = ldName || title;
  const text = [name, brand && `brand: ${decode(String(brand))}`, ldDesc || desc].filter(Boolean).join('. ');
  return {
    url,
    title: name,
    brand: decode(String(brand || '')),
    description: ldDesc || desc,
    price: price ? String(price) : null,
    currency: currency ? String(currency) : null,
    price_source: priceSource,
    price_ambiguous: priceAmbiguous,
    text,
    /* A title alone is not a read. A page whose only words are its title gets
       classified on the site name: a Wikipedia link was read as "Headphones -
       Wikipedia" and the answer said nothing in the tariff is described as
       "wikipedia". A page counts as readable when it carries a description or
       a price, not merely a long title. */
    readable: Boolean(name && (ldDesc || desc || price)),
  };
}

export async function fetchProductPage(rawUrl) {
  const check = checkUrl(rawUrl);
  if (!check.ok) return { ok: false, reason: check.reason };
  const url = check.url;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url.toString(), {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
        'accept-language': 'en,ar;q=0.8',
        accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return { ok: false, reason: `the page answered HTTP ${res.status}` };
    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) return { ok: false, reason: 'the page is too large to read' };
    const html = new TextDecoder('utf-8').decode(buf);
    const page = readPage(html, url.toString());
    if (!page.readable) {
      return { ok: false, reason: 'the page carries no product summary a server can read (a browser or the product text is needed)', page };
    }
    return { ok: true, page };
  } catch (e) {
    return { ok: false, reason: e && e.name === 'AbortError' ? 'the page took too long to answer' : 'the page could not be reached' };
  } finally {
    clearTimeout(timer);
  }
}
