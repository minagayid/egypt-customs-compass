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

export function readPage(html, url) {
  const product = jsonLdProduct(html);
  const title = meta(html, 'og:title') || meta(html, 'twitter:title') || decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1]);
  const desc = meta(html, 'og:description') || meta(html, 'description') || meta(html, 'twitter:description');
  const ldName = product && typeof product.name === 'string' ? decode(product.name) : '';
  const ldDesc = product && typeof product.description === 'string' ? decode(product.description) : '';
  const brand = (product && product.brand && (product.brand.name || product.brand)) || meta(html, 'og:site_name') || '';
  const price = (product && product.offers && (product.offers.price || (product.offers[0] && product.offers[0].price))) || meta(html, 'product:price:amount') || '';
  const currency = (product && product.offers && (product.offers.priceCurrency || (product.offers[0] && product.offers[0].priceCurrency))) || meta(html, 'product:price:currency') || '';

  const name = ldName || title;
  const text = [name, brand && `brand: ${decode(String(brand))}`, ldDesc || desc].filter(Boolean).join('. ');
  return {
    url,
    title: name,
    brand: decode(String(brand || '')),
    description: ldDesc || desc,
    price: price ? String(price) : null,
    currency: currency ? String(currency) : null,
    text,
    readable: Boolean(name && (ldDesc || desc || name.length > 12)),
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
