// A link in the search box, resolved to something searchable.
//
// A publisher page is a URL, not a query. The page used to strip the host and
// search the slug, which on a real article URL is a string of letters and digits
// that matches nothing. This reads the page instead and takes the identifier it
// declares: citation_doi, a doi.org link, dc.identifier, or an arXiv id, with the
// title as the fallback.
//
// The fetch is the deployment's, so the guards are here: http and https only, no
// private or loopback host, a size cap, a timeout, and no following a redirect to
// somewhere else.

const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 8000;
const DOI = /\b10\.\d{4,9}\/[^\s"'<>&]+/;

/* A DOI whose slash is escaped is still a DOI once the escape is undone. decode()
   below is the HTML entity decoder and leaves a percent escape alone, so this is
   its own step. */
const unescapeDoi = (value) => {
  const text = String(value == null ? '' : value);
  if (!/%[0-9a-f]{2}/i.test(text)) return text;
  try { return decodeURIComponent(text); } catch { return text; }
};

export function identifierFromUrl(raw) {
  const text = String(raw == null ? '' : raw).trim();
  const doiInUrl = /^https?:\/\/(?:dx\.)?doi\.org\/(10\.[^\s?#]+)/i.exec(text);
  if (doiInUrl) return { kind: 'doi', value: decodeURIComponent(doiInUrl[1]) };
  const arxiv = /^https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf)\/([0-9]{4}\.[0-9]{4,5})(?:v\d+)?/i.exec(text);
  if (arxiv) return { kind: 'arxiv', value: arxiv[1] };
  const bareDoi = DOI.exec(text);
  if (bareDoi) return { kind: 'doi', value: bareDoi[0].replace(/[.,;)]+$/, '') };
  return null;
}

const decode = (s) => String(s || '')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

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

/* What the page says about itself. A page can carry several of these; the first
   identifier found wins, in the order a citation manager would trust them. */
export function readCitation(html) {
  const body = String(html == null ? '' : html);
  const title = meta(body, 'citation_title') || meta(body, 'dc.title') || meta(body, 'og:title')
    || decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(body) || [])[1]);
  const candidates = [
    meta(body, 'citation_doi'), meta(body, 'dc.identifier'), meta(body, 'dc.identifier.doi'),
    meta(body, 'prism.doi'), meta(body, 'bepress_citation_doi'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    /* A publisher's metadata can carry the DOI with its slash escaped, as
       Wikipedia's does ("10.1016%2Fj.buildenv..."). Decoded before the pattern is
       tried, because escaped it is not a DOI to the pattern at all, and the search
       box would then read the number as words and find nothing. */
    const found = DOI.exec(unescapeDoi(decode(candidate)));
    if (found) return { doi: found[0].replace(/[.,;)]+$/, ''), title };
  }
  const arxivMeta = meta(body, 'citation_arxiv_id') || meta(body, 'arxiv_id');
  if (/^\d{4}\.\d{4,5}$/.test(arxivMeta)) return { arxiv: arxivMeta, title };
  const link = /https?:\/\/(?:dx\.)?doi\.org\/(10\.[^\s"'<>&]+)/i.exec(body);
  if (link) return { doi: decode(link[1]).replace(/[.,;)]+$/, ''), title };
  return { title };
}

/* A hostname is not an address. A dotless number is one - 2130706433 is 127.0.0.1 and
   0x7f000001 is the same - and the old test only looked at dotted quads, so those walked
   straight through. Everything that can name a private, loopback or link-local address is
   refused here, in the form it arrives in. */
export function isPrivateHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (host === '::1' || host === '::' || /^f[cd][0-9a-f]{2}:/.test(host) || /^fe80:/.test(host) || host.startsWith('::ffff:')) return true;
  if (/^\d+$/.test(host)) return true;
  if (/^0x[0-9a-f]+$/.test(host)) return true;
  const quad = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (quad) {
    const [a, b] = [Number(quad[1]), Number(quad[2])];
    if (quad.slice(1).some((part) => Number(part) > 255)) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (!host.includes('.')) return true;
  return false;
}

export function checkUrl(raw, base) {
  let url;
  try {
    url = new URL(String(raw == null ? '' : raw).trim(), base ? String(base) : undefined);
  } catch {
    return { ok: false, reason: 'not_a_url' };
  }
  if (!/^https?:$/.test(url.protocol)) return { ok: false, reason: 'only_http' };
  if (isPrivateHost(url.hostname)) return { ok: false, reason: 'private_host' };
  if (url.username || url.password) return { ok: false, reason: 'credentials_in_url' };
  return { ok: true, url };
}

/* The sources this site reads links from. A reader's link is opened only when its
   host is one of these; a link from anywhere else is answered with an explanation
   instead of a request, so the deployment never fetches a destination chosen by
   whoever wrote the link. */
export const SOURCE_HOSTS = [
  'doi.org', 'arxiv.org', 'europepmc.org', 'ebi.ac.uk', 'crossref.org', 'openalex.org',
  'datacite.org', 'semanticscholar.org', 'data.epo.org', 'epo.org', 'eapo.org', 'uspto.gov',
];

export function isSourceHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
  if (!host) return false;
  return SOURCE_HOSTS.some((domain) => host === domain || host.endsWith('.' + domain));
}

/* A redirect is a second address, and it gets the same checks as the first. The old code
   refused every redirect, which was safe and useless: doi.org answers with a redirect to the
   publisher on almost every DOI. Each hop is validated now, the count and the clock are
   bounded, and a hop that lands on a private host or carries credentials ends the chain. */
export const MAX_REDIRECTS = 5;

async function readCapped(res, limit) {
  /* The cap has to hold while the body is arriving. Reading arrayBuffer() first and checking
     its length afterwards downloads whatever the server sends and then complains. */
  const body = res.body;
  if (!body || typeof body.getReader !== 'function') {
    const buffer = await res.arrayBuffer();
    if (buffer.byteLength > limit) return { ok: false, reason: 'too_large' };
    return { ok: true, bytes: new Uint8Array(buffer) };
  }
  const reader = body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      try { await reader.cancel(); } catch (error) { /* already closed */ }
      return { ok: false, reason: 'too_large' };
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.byteLength; }
  return { ok: true, bytes: out };
}

/* The whole job: an identifier already in the URL is taken without a request; a
   page is fetched only when there is nothing to take. */
export async function resolveLink(raw, { fetcher = fetch } = {}) {
  const direct = identifierFromUrl(raw);
  if (direct) return { ok: true, ...direct, source: 'url' };
  let check = checkUrl(raw);
  if (!check.ok) return { ok: false, reason: check.reason };
  /* A link outside the sources is not opened, and the page says so and asks for the
     DOI or the title instead. This is the rule that keeps the deployment from being
     pointed at an address its reader chose. */
  if (!isSourceHost(check.url.hostname)) return { ok: false, reason: 'source_not_supported' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let res = null;
    let hops = 0;
    for (;;) {
      res = await fetcher(check.url.toString(), {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'user-agent': 'Mozilla/5.0 (compatible; AtlasWorkbench/1.0)',
          accept: 'text/html,application/xhtml+xml',
        },
      });
      if (!(res.status >= 300 && res.status < 400)) break;
      const location = res.headers?.get?.('location') || '';
      if (!location) return { ok: false, reason: 'redirect_without_location' };
      hops += 1;
      if (hops > MAX_REDIRECTS) return { ok: false, reason: 'too_many_redirects' };
      /* The next address is checked exactly like the first: same protocol rule, same private
         host rule, same credential rule. A redirect is where a public URL becomes a probe. */
      check = checkUrl(location, check.url);
      if (!check.ok) return { ok: false, reason: check.reason === 'private_host' ? 'redirect_to_private_host' : check.reason };
      /* A redirect is a second address, so it is held to the same list as the first:
         a source that sends the request on to a publisher ends the chain there. */
      if (!isSourceHost(check.url.hostname)) return { ok: false, reason: 'redirect_outside_sources' };
    }
    if (!res.ok) return { ok: false, reason: `http_${res.status}` };
    const type = String(res.headers?.get?.('content-type') || '');
    if (type && !/text\/html|application\/xhtml/i.test(type)) return { ok: false, reason: 'not_html' };
    const read = await readCapped(res, MAX_BYTES);
    if (!read.ok) return { ok: false, reason: read.reason };
    const html = new TextDecoder('utf-8').decode(read.bytes);
    const found = readCitation(html);
    if (found.doi) return { ok: true, kind: 'doi', value: found.doi, title: found.title, source: 'page' };
    if (found.arxiv) return { ok: true, kind: 'arxiv', value: found.arxiv, title: found.title, source: 'page' };
    if (found.title && found.title.length >= 12) return { ok: true, kind: 'title', value: found.title, title: found.title, source: 'page' };
    return { ok: false, reason: 'no_identifier' };
  } catch (error) {
    return { ok: false, reason: error && error.name === 'AbortError' ? 'timeout' : 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}
