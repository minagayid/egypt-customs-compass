import { PILOT_GRANTS, PILOT_SCOPE } from './innovator-pilot-grants.mjs';
import { availability } from './innovator-availability.mjs';

const REQUEST_MS = 4000;
const MAX_RESULTS = 8;
export const MAX_PUBLIC_PATENT_WORDS = 3;
const PAPER_TYPES = new Set(['journal-article', 'proceedings-article', 'posted-content']);
const OPENALEX_TYPES = new Set(['article', 'preprint', 'review']);
const asArray = (x) => Array.isArray(x) ? x : x == null ? [] : [x];
import { decodeEntities } from './innovator-papers.mjs';

const clean = (x) => typeof x === 'string'
  ? decodeEntities(x).replace(/<[^>]*>/g, '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 250) : '';
const dateString = (year, month, day) => {
  if (!/^\d{4}$/.test(String(year))) return '';
  if (!Number.isInteger(+month) || +month < 1 || +month > 12) return String(year);
  const ym = `${year}-${String(+month).padStart(2, '0')}`;
  if (!Number.isInteger(+day) || +day < 1 || +day > new Date(Date.UTC(+year, +month, 0)).getUTCDate()) return ym;
  return `${ym}-${String(+day).padStart(2, '0')}`;
};

// Only user-reviewed public search words belong here. This format check is not
// a classifier for confidential content; never call this endpoint with a brief.
// The keyword rules live in one place so the patent lookup and the paper search
// cannot drift apart.
import { normalizeKeywords } from './innovator-query.mjs';

export function validateSourceQuery(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1 || typeof body.query !== 'string') return null;
  const query = normalizeKeywords(body.query);
  return query && query.split(' ').length <= MAX_PUBLIC_PATENT_WORDS ? query : null;
}

function doi(value) {
  const x = typeof value === 'string' ? value.trim().replace(/^https:\/\/doi\.org\//i, '').toLowerCase() : '';
  return /^10\.\d{4,9}\/[!-~]+$/.test(x) && x.length <= 230 ? x : '';
}

function paper(item, kind) {
  const crossref = kind === 'Crossref';
  const number = doi(crossref ? item?.DOI : item?.doi);
  const title = clean(crossref ? item?.title?.[0] : item?.display_name);
  const type = item?.type;
  if (!(crossref ? PAPER_TYPES : OPENALEX_TYPES).has(type) || !title || !number) return null;
  const date = crossref
    ? dateString(...(item?.published?.['date-parts']?.[0] ?? []))
    : dateString(...String(item?.publication_date || item?.publication_year || '').split('-'));
  if (!date) return null;
  const encodedDoi = number.split('/').map(encodeURIComponent).join('/');
  return { id: `doi:${number}`, title, source: kind, number, date, url: `https://doi.org/${encodedDoi}`, type };
}

function rankedPilot(query) {
  const concepts = (x) => x.toLocaleLowerCase('en').match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  const aliases = new Map([
    ['photovoltaic', 'solar'], ['pv', 'solar'], ['panels', 'panel'], ['modules', 'panel'], ['module', 'panel'],
    ['washing', 'cleaning'], ['clean', 'cleaning'], ['robotic', 'robot'], ['brushes', 'brush'],
    ['شمسي', 'solar'], ['شمسية', 'solar'], ['الشمسية', 'solar'], ['ألواح', 'panel'], ['الواح', 'panel'], ['تنظيف', 'cleaning'], ['غبار', 'dust'], ['فرشاة', 'brush'],
  ]);
  const stop = new Set(['the', 'with', 'from', 'and', 'for', 'device', 'system', 'method', 'apparatus']);
  const keys = (x) => new Set(concepts(x).map(t => aliases.get(t) || t).filter(t => !stop.has(t)));
  const terms = keys(query);
  const relevant = /^(?:US|EP)\d+B[12]$/;
  return PILOT_GRANTS.filter(([number]) => relevant.test(number)).map(([number, title, date, source, url, tags]) => {
    const recordTerms = keys(`${title} ${tags}`);
    const score = [...terms].filter(t => recordTerms.has(t)).length;
    return { score, result: { id: `patent:${number}`, number, title, date, source, url, type: 'grant' } };
  }).filter(({score, result}) => (score >= 2 && score >= terms.size / 2) || query.toUpperCase() === result.number)
    .sort((a, b) => b.score - a.score || b.result.date.localeCompare(a.result.date)).map(a => a.result);
}

function upstreamError(reason) { return Object.assign(new Error(reason), { reason }); }
async function fetchJson(fetcher, url, init = {}) {
  /* A caller may need longer than the four seconds the paper registers get:
     Google Patents answers in one to three seconds but builds the page's own
     result list, so it is given room rather than being cut off mid-answer. */
  const { timeoutMs = REQUEST_MS, ...rest } = init;
  const res = await fetcher(url, { ...rest, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs),
    headers: { accept: 'application/json', ...rest.headers } });
  if (res.status >= 300 && res.status < 400) throw upstreamError('redirect');
  if (!res.ok) throw upstreamError(res.status === 429 ? 'rate_limited' :
    res.status === 401 || res.status === 403 ? 'access_denied' : 'upstream_error');
  return res.json();
}

async function crossref(query, fetcher) {
  const url = new URL('https://api.crossref.org/works');
  url.search = new URLSearchParams({ 'query.bibliographic': query, rows: '8', select: 'DOI,title,published,type' });
  const data = await fetchJson(fetcher, url);
  if (data?.status !== 'ok' || !Array.isArray(data?.message?.items)) throw upstreamError('invalid_response');
  return data.message.items.map(row => paper(row, 'Crossref')).filter(Boolean);
}

async function openAlex(query, fetcher) {
  const url = new URL('https://api.openalex.org/works');
  url.search = new URLSearchParams({ search: query, per_page: '8', select: 'id,doi,display_name,publication_date,publication_year,type' });
  const data = await fetchJson(fetcher, url);
  if (!Array.isArray(data?.results)) throw upstreamError('invalid_response');
  return data.results.map(row => paper(row, 'OpenAlex')).filter(Boolean);
}

let cachedOpsToken;
async function epoToken(credentials, fetcher) {
  if (cachedOpsToken?.id === credentials.id && cachedOpsToken?.secret === credentials.secret && cachedOpsToken.expiry > Date.now()) return cachedOpsToken.token;
  const bytes = new TextEncoder().encode(`${credentials.id}:${credentials.secret}`);
  const auth = `Basic ${btoa(String.fromCharCode(...bytes))}`;
  const data = await fetchJson(fetcher, new URL('https://ops.epo.org/3.2/auth/accesstoken'), {
    method: 'POST', headers: { authorization: auth, 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (typeof data?.access_token !== 'string' || !data.access_token) throw upstreamError('invalid_response');
  const ttl = Number(data.expires_in);
  if (Number.isFinite(ttl) && ttl > 45) cachedOpsToken = { ...credentials, token: data.access_token,
    expiry: Date.now() + 1000 * (Math.min(ttl, 1200) - 30) };
  return data.access_token;
}

// Recognize both documented representations for one/repeated BadgerFish elements.
function* exchangeDocs(container) {
  for (const entry of asArray(container)) {
    if (entry?.['exchange-document']) yield* asArray(entry['exchange-document']);
    else if (entry?.['@country']) yield entry;
  }
}

export function normalizeOps(payload) {
  const result = payload?.['ops:world-patent-data']?.['ops:biblio-search'];
  if (!result || !/^\d+$/.test(String(result['@total-result-count']))) throw upstreamError('invalid_response');
  if (+result['@total-result-count'] === 0) return [];
  const container = result?.['ops:search-result']?.['exchange-documents'];
  if (!container || ![...exchangeDocs(container)].length) throw upstreamError('invalid_response');
  const grants = [];
  for (const row of exchangeDocs(container)) {
    /* The root attributes of an exchange-document are not the publication identity.
       In the EPO REST guide the root identifier is EP95901961B2, while the real
       publication is EP0729353B2: country, document number and kind come from the
       separate fields of the publication-reference, and the document number keeps its
       leading zero. Reading the root is how the page showed the wrong number. */
    const bibRow = row?.['bibliographic-data'];
    const pubDocs = asArray(bibRow?.['publication-reference']?.['document-id']);
    const docdb = pubDocs.find(x => x?.['@document-id-type'] === 'docdb')
      || pubDocs.find(x => x?.['@document-id-type'] === 'epodoc')
      || pubDocs[0];
    const country = docdb?.['country']?.['$'] || docdb?.['@country'] || row?.['@country'];
    const kind = docdb?.['kind']?.['$'] || docdb?.['@kind'] || row?.['@kind'];
    const serial = docdb?.['doc-number']?.['$'] || docdb?.['@doc-number'] || row?.['@doc-number'];
    // Deliberately narrow: do not infer grant status from foreign kind codes,
    // PCT publications, US reissues, or non-grant application publications.
    /* B1/B2 are grants; A1/A2 are application publications and are kept as such
       rather than dropped, so a publication pair such as EP1000000A1 and
       EP1000000B1 keeps both halves with their own dates and kinds. */
    if (!['EP', 'US'].includes(country) || !/^[AB][12]$/.test(kind) || !/^\d{5,11}$/.test(String(serial))) continue;
    const bib = bibRow;
    const titles = asArray(bib?.['invention-title']);
    const title = clean((titles.find(x => x?.['@lang'] === 'en') || titles[0])?.['$']);
    const doc = docdb;
    const rawDate = doc?.date?.['$'];
    const iso = typeof rawDate === 'string' && /^\d{8}$/.test(rawDate) ? dateString(rawDate.slice(0, 4), rawDate.slice(4, 6), rawDate.slice(6, 8)) : '';
    if (!title || iso.length !== 10) continue;
    // Keep the document number exactly as the register gives it, leading zero included.
    const number = `${country}${String(serial)}${kind}`;
    // Official grant links, using the EPO EPS REST format or USPTO PDF format.
    const url = country === 'EP' ? `https://data.epo.org/publication-server/rest/v1.2/patents/EP${serial.padStart(7, '0')}NW${kind}/document.pdf`
      : `https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/${serial}`;
    grants.push({ id: `patent:${number}`, title, source: 'EPO OPS', number, date: iso, url,
      type: kind[0] === 'B' ? 'grant' : 'application', country, kind });
  }
  return grants;
}

async function epoOps(query, fetcher, env) {
  // Reject rather than silently omitting user-approved search terms. Validate before
  // the token request so invalid searches do not consume any provider allowance.
  const keywordQuery = validateSourceQuery({ query });
  if (!keywordQuery) throw upstreamError('public_keywords_required');
  const token = await epoToken({ id: env.EPO_OPS_KEY, secret: env.EPO_OPS_SECRET }, fetcher);
  const url = new URL('https://ops.epo.org/3.2/rest-services/published-data/search/biblio');
  // Input is already validated. Use a small fixed result range on the free tier.
  // Match title/abstract terms, then verify jurisdiction and kind independently.
  const terms = [...new Set(keywordQuery.toLowerCase().split(' '))].map(term => `ta="${term}"`);
  url.search = new URLSearchParams({ q: terms.join(' AND '), Range: '1-30' });
  const rows = normalizeOps(await fetchJson(fetcher, url, { headers: { authorization: `Bearer ${token}` } }));
  const retrieved = new Date().toISOString().slice(0, 10);
  // Biblio search supplies a record, not a proof the document text was readable.
  return rows.map(row => ({...row, availability: {
    state: 'metadata_only', exists: true, readable: null, retrieved,
  }}));
}

/* Google Patents is the one free patent source that answered a topic query: its
   own result page asks this endpoint for the list, and it returns a title, an
   abstract snippet, the publication number and its date, and the assignee where
   it has one. No key, no registration, no card. It is a single source, so the
   page names it and says what it does not cover instead of implying a family of
   patent registers. */
const GOOGLE_PATENTS_SCOPE = 'Publication titles and abstract snippets that Google Patents indexes, worldwide, up to 8 records from the first page of matches. Google does not publish how complete or how fresh that index is. Legal status and full document text are not checked.';

const stripTags = (x) => clean(String(x || '').replace(/<[^>]+>/g, ' '));

export function normalizeGooglePatents(payload) {
  const clusters = payload?.results?.cluster;
  if (!Array.isArray(clusters)) throw upstreamError('invalid_response');
  const rows = [];
  for (const cluster of clusters) {
    for (const entry of asArray(cluster?.result)) {
      const p = entry?.patent;
      const number = clean(p?.publication_number).toUpperCase();
      const title = stripTags(p?.title);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(p?.publication_date || '')) ? p.publication_date : '';
      if (!number || !title) continue;
      const country = (number.match(/^[A-Z]{2}/) || [''])[0];
      const kind = (number.match(/([A-Z]\d?)$/) || ['', ''])[1];
      rows.push({
        id: `patent:${number}`,
        title,
        abstract: stripTags(p?.snippet),
        source: 'Google Patents',
        number,
        date,
        assignee: stripTags(p?.assignee),
        inventor: stripTags(p?.inventor),
        country,
        kind,
        type: /B\d?$/.test(number) ? 'grant' : 'application',
        url: `https://patents.google.com/patent/${encodeURIComponent(number)}/en`,
      });
    }
  }
  return rows;
}

async function googlePatents(query, fetcher) {
  const keywordQuery = validateSourceQuery({ query });
  if (!keywordQuery) throw upstreamError('public_keywords_required');
  const url = new URL('https://patents.google.com/xhr/query');
  url.searchParams.set('url', 'q=' + keywordQuery);
  let data;
  try {
    data = await fetchJson(fetcher, url, { timeoutMs: 12000 });
  } catch (err) {
    /* Google answers automated queries with its "Sorry..." block page and a 503.
       That is the source refusing this request, not an outage, and the page says
       so and hands the person the manual route instead of an empty list. */
    throw upstreamError(err.reason === 'upstream_error' || err.reason === 'access_denied'
      ? 'blocked' : (err.reason || 'upstream_error'));
  }
  const retrieved = new Date().toISOString().slice(0, 10);
  return normalizeGooglePatents(data).map((row) => ({ ...row, availability: {
    state: 'metadata_only', exists: true, readable: null, retrieved,
  } }));
}

const distinct = (rows) => rows.filter((x, idx) => rows.findIndex(y => x.id === y.id) === idx);
const report = (id, name, kind, scope, status, count, reason) => ({ id, name, kind, scope, status, count, ...(reason ? { reason } : {}) });
async function run(id, name, kind, scope, lookup) {
  try {
    const rows = distinct(await lookup());
    return { rows, source: report(id, name, kind, scope, 'ok', rows.length) };
  } catch (err) {
    return { rows: [], source: report(id, name, kind, scope, 'failed', 0, err.reason || (err.name === 'TimeoutError' ? 'timeout' : 'request_failed')) };
  }
}

export async function lookupSources(query, env = {}, fetcher = fetch, {publicPatentOnly = false} = {}) {
  const opsScope = 'Up to 8 US and European A1/A2/B1/B2 bibliographic records from the first 30 EPO OPS title/abstract matches. Document text and legal status are not checked.';
  if (publicPatentOnly && !validateSourceQuery({ query })) {
    return { patents: [], sources: [report('epo-ops', 'EPO Open Patent Services', 'patent', opsScope, 'failed', 0, 'public_keywords_required')] };
  }
  const ops = env.EPO_OPS_KEY && env.EPO_OPS_SECRET && env.EPO_OPS_FREE_ONLY === 'true'
    ? run('epo-ops', 'EPO Open Patent Services', 'patent', opsScope, () => epoOps(query, fetcher, env))
    : { rows: [], source: report('epo-ops', 'EPO Open Patent Services', 'patent', opsScope, 'not_configured', 0, 'free_credentials_required') };
  if (publicPatentOnly) {
    /* Google Patents first, because it is the one that answers without a key.
       EPO OPS joins in only on a deployment that holds free credentials, and its
       own line says so either way: a source that is not configured is not a
       source that found nothing. */
    const [gp, live] = await Promise.all([
      run('google-patents', 'Google Patents', 'patent', GOOGLE_PATENTS_SCOPE, () => googlePatents(query, fetcher)),
      ops,
    ]);
    const rows = distinct([...gp.rows, ...live.rows]).slice(0, MAX_RESULTS);
    return {
      patents: rows,
      sources: [
        { ...gp.source, returned: Math.min(gp.rows.length, MAX_RESULTS), coverage: { lag: 'not published by the source', scope: GOOGLE_PATENTS_SCOPE } },
        { ...live.source, returned: Math.min(live.rows.length, MAX_RESULTS) },
      ],
    };
  }
  const [grants, cr, oa] = await Promise.all([
    ops,
    run('crossref', 'Crossref', 'paper', 'Live DOI metadata; up to 8 matches. A DOI does not mean open full text.', () => crossref(query, fetcher)),
    run('openalex', 'OpenAlex', 'paper', 'Live DOI metadata; up to 8 matches on anonymous access. Can include preprints.', () => openAlex(query, fetcher)),
  ]);
  const pilot = rankedPilot(query);
  const dates = PILOT_GRANTS.map(row => row[2]).sort();
  const local = { ...report('pilot-grants', 'Local grant pilot', 'patent', PILOT_SCOPE, 'ok', pilot.length),
    coverage: { recordCount: PILOT_GRANTS.length, startDate: dates[0], endDate: dates.at(-1), exhaustive: false } };
  /* Every patent row carries its availability, so the page and the exports can say
     what kind of answer it is: present, unreadable, withdrawn, number unused,
     document missing, snapshot miss or timeout. A row with no state is a bug. */
  const patents = distinct([...grants.rows, ...pilot]).slice(0, MAX_RESULTS).map((row) => ({
    ...row,
    availability: row.availability || availability({ status: row.status, snapshot: row.snapshot,
      readable: row.availability?.state === 'metadata_only' ? null : row.readable !== false, answered: true }),
    readable: row.availability?.state === 'metadata_only' ? null : row.readable !== false,
    kind: row.kind || (String(row.number || '').match(/[A-Z]\d$/) || [''])[0].replace(/\d$/, ''),
  }));
  return { patents: patents,
    papers: distinct(cr.rows.flatMap((row, i) => [row, oa.rows[i]].filter(Boolean)).concat(oa.rows.slice(cr.rows.length))).slice(0, MAX_RESULTS),
    sources: [grants.source, local, cr.source, oa.source] };
}
