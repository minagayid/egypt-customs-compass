/**
 * Paged paper search across public paper metadata sources, with a real count from
 * each one.
 *
 * The point of this module is that "how many exist" and "what am I looking at"
 * are two different numbers, and the page has to show both. Each provider is
 * asked for a page and for its own total; a provider that fails keeps its own
 * failed line and never turns into "no results". Nothing here touches patents:
 * there is no free, unauthenticated patent search, so patents stay absent and
 * the page says so rather than dressing a paper result as a patent result.
 */

import { fullDateBound, normalizeDate, normalizeKeywords, normalizeRange } from './innovator-query.mjs';

const REQUEST_MS = 9000;
export const DEFAULT_PER_PAGE = 50;
export const MAX_PER_PAGE = 100;
export const MAX_PAGE = 100; // page * perPage stays under each provider's 10,000 cap

const CROSSREF_TYPES = new Set(['journal-article', 'proceedings-article', 'book-chapter', 'posted-content', 'report', 'dissertation']);
const OPENALEX_TYPES = new Set(['article', 'preprint', 'review', 'book-chapter', 'proceedings-article']);
const SORTS = new Set(['new', 'old', 'rel', 'cited']);

const asArray = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', hellip: '...', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"' };

/** Registries send entities, sometimes twice-encoded. Decode to text before it is rendered. */
export function decodeEntities(input) {
  let out = String(input == null ? '' : input);
  for (let pass = 0; pass < 3; pass += 1) {
    const next = out
      .replace(/&#x([0-9a-f]+);/gi, (m, hex) => {
        const code = parseInt(hex, 16);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
      })
      .replace(/&#(\d+);/g, (m, dec) => {
        const code = Number(dec);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
      })
      .replace(/&([a-z]+);/gi, (m, name) => (NAMED[name.toLowerCase()] !== undefined ? NAMED[name.toLowerCase()] : m));
    if (next === out) break;
    out = next;
  }
  return out;
}

const text = (x) => (typeof x === 'string'
  ? decodeEntities(x).replace(/<[^>]*>/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim()
  : '');

const dateString = (year, month, day) => {
  if (!/^\d{4}$/.test(String(year))) return '';
  if (!Number.isInteger(+month) || +month < 1 || +month > 12) return String(year);
  const ym = `${year}-${String(+month).padStart(2, '0')}`;
  if (!Number.isInteger(+day) || +day < 1 || +day > new Date(Date.UTC(+year, +month, 0)).getUTCDate()) return ym;
  return `${ym}-${String(+day).padStart(2, '0')}`;
};

export function normalizeDoi(value) {
  let x = typeof value === 'string' ? value.trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').toLowerCase() : '';
  /* A DOI that arrives percent-encoded ("10.1016%2Fj.buildenv...") is still the
     same DOI; left encoded it fails the test below and the number is searched as
     if it were words. */
  if (/%[0-9a-f]{2}/i.test(x)) {
    try { x = decodeURIComponent(x); } catch { /* leave it as it came */ }
  }
  x = x.toLowerCase();
  if (x.includes('\\') || x.split('/').some(segment => segment === '.' || segment === '..')) return '';
  return /^10\.\d{4,9}\/[!-~]+$/.test(x) && x.length <= 230 ? x : '';
}

export function doiUrl(doi) {
  return doi ? `https://doi.org/${doi.split('/').map(encodeURIComponent).join('/')}` : '';
}

/** Validate the JSON body of a paper search. Unknown keys are refused. */
export function validatePaperSearch(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const allowed = ['query', 'from', 'to', 'page', 'perPage', 'sort', 'type', 'mode'];
  if (Object.keys(body).some((k) => !allowed.includes(k))) return null;
  /* A DOI is an identifier, not a phrase. Through the keyword path the slashes
     and the dotted parts were split into words, the registers were asked for
     those words, and a number they can serve by name came back empty. */
  const doi = normalizeDoi(body.query);
  const query = doi || normalizeKeywords(body.query);
  if (!query) return null;
  const range = normalizeRange(body.from, body.to);
  if (!range) return null;
  const page = body.page == null ? 1 : Number(body.page);
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) return null;
  const perPage = body.perPage == null ? DEFAULT_PER_PAGE : Number(body.perPage);
  if (!Number.isInteger(perPage) || perPage < 1 || perPage > MAX_PER_PAGE) return null;
  const sort = body.sort == null || body.sort === '' ? 'rel' : String(body.sort);
  if (!SORTS.has(sort)) return null;
  const type = body.type == null || body.type === '' ? '' : String(body.type);
  if (type && !CROSSREF_TYPES.has(type)) return null;
  /* Title mode used to be dropped here, so it changed the arXiv query and the label
     and nothing else. It is part of the search now. */
  const mode = body.mode == null || body.mode === '' ? 'all' : String(body.mode);
  if (!['all', 'title'].includes(mode)) return null;
  return { query, doi, from: range.from, to: range.to, page, perPage, sort, type, mode };
}

/* A DOI lookup is a lookup by number, and the date range is still the reader's: it was
   dropped on this path, so a 2024 record came back under a 2020 cutoff with nothing said.
   The range now travels with the number, and the row that falls outside it is marked
   rather than hidden, because a number typed by hand is an explicit request for that
   record. One function, so the route and its tests cannot disagree about it. */
export function doiLookupParams(body) {
  const validated = validatePaperSearch(body);
  if (!validated || !validated.doi) return null;
  const { query, doi, from, to } = validated;
  return { query, doi, from, to, page: 1, perPage: 10, sort: 'rel', type: '', mode: 'all' };
}

export function crossrefUrl({ query, from, to, page, perPage, sort, type }) {
  const url = new URL('https://api.crossref.org/works');
  const filters = [];
  if (from) filters.push(`from-pub-date:${fullDateBound(from, 'start')}`);
  if (to) filters.push(`until-pub-date:${fullDateBound(to, 'end')}`);
  if (type) filters.push(`type:${type}`);
  url.search = new URLSearchParams({
    'query.bibliographic': query,
    rows: String(perPage),
    offset: String((page - 1) * perPage),
    /* update-to is where Crossref states a retraction or a correction, and it has to be
       named in the select or it is never returned. */
    select: 'DOI,title,container-title,issued,published,author,type,abstract,is-referenced-by-count,link,update-to,relation',
  });
  if (filters.length) url.searchParams.set('filter', filters.join(','));
  if (sort === 'new') { url.searchParams.set('sort', 'published'); url.searchParams.set('order', 'desc'); }
  else if (sort === 'old') { url.searchParams.set('sort', 'published'); url.searchParams.set('order', 'asc'); }
  else if (sort === 'cited') { url.searchParams.set('sort', 'is-referenced-by-count'); url.searchParams.set('order', 'desc'); }
  return url;
}

/* OpenAlex meters unkeyed callers on a small daily budget shared across everyone on
   the same network, and the page prints its 429 as a source that did not answer.
   One more thing about that budget, so nobody spends an hour rediscovering it: an
   agent key: the first one, issued 3 December 2026, was never activated and was
   revoked on 25 December 2026. A second was requested the same night and activated,
   and the deployment now sends it as api_key, so this source answers from its own
   budget instead of the shared keyless one. A deployment without OPENALEX_API_KEY
   behaves exactly as it did before.
   The contact address is sent because OpenAlex asks callers to identify themselves,
   and it is the right way to be a good citizen of a free service - but it is not a
   fix for the budget: OpenAlex says in its own response that "the mailto parameter
   doesn't raise this limit". Only a key raises it, and a key has to be issued to the
   account's own email address. */
export const OPENALEX_CONTACT = 'minagayid@gmail.com';

export function openAlexUrl({ query, from, to, page, perPage, sort, type, contact, openAlexKey }) {
  const url = new URL('https://api.openalex.org/works');
  const filters = [];
  // OpenAlex wants a full date; a year alone is widened to its first and last day
  // rather than sent as-is, which it rejects.
  if (from) filters.push(`from_publication_date:${fullDateBound(from, 'start')}`);
  if (to) filters.push(`to_publication_date:${fullDateBound(to, 'end')}`);
  // OpenAlex spells a few types differently from Crossref; map or drop the filter.
  const mapped = { 'journal-article': 'article', 'posted-content': 'preprint', 'report': 'report', 'dissertation': 'dissertation' }[type] || type;
  if (mapped && OPENALEX_TYPES.has(mapped)) filters.push(`type:${mapped}`);
  url.search = new URLSearchParams({
    search: query,
    per_page: String(perPage),
    page: String(page),
    mailto: contact || OPENALEX_CONTACT,
    /* abstract_inverted_index is the only abstract OpenAlex gives away without a
       key, and it is the difference between a row a person can judge and a row
       that is just a title. Crossref carries an abstract on about one record in
       four; OpenAlex carries one on nearly all of them. */
    /* is_retracted is the one field that changes what a record means, and a select list
       that leaves it out makes the flag unreadable however well the reader is written:
       measured on 25 December, a retracted Lancet paper came back with no flag at all
       because it was not asked for. */
    select: 'id,doi,display_name,publication_date,type,cited_by_count,primary_location,best_oa_location,abstract_inverted_index,is_retracted',
  });
  /* A key, when the deployment has one, is what raises the day's budget; the
     mailto above only identifies the caller. Sent as the query parameter the
     service documents, and never sent when the deployment has no key. */
  if (openAlexKey) url.searchParams.set('api_key', openAlexKey);
  if (filters.length) url.searchParams.set('filter', filters.join(','));
  if (sort === 'new') url.searchParams.set('sort', 'publication_date:desc');
  else if (sort === 'old') url.searchParams.set('sort', 'publication_date:asc');
  else if (sort === 'cited') url.searchParams.set('sort', 'cited_by_count:desc');
  return url;
}

/* arXiv is asked in the terms the page offers, not with one loose `all:` match:
   every word must appear, the field is the title when the person chose title
   only, and a date range becomes its submittedDate range. Sorting is arXiv's own
   two orders; there is no citation sort because it has no citation counts. */
export function arxivUrl({ query, page, perPage, from, to, sort, mode }) {
  const url = new URL('https://export.arxiv.org/api/query');
  const words = String(query || '').trim().split(/\s+/).filter(Boolean).slice(0, 12);
  const field = mode === 'title' ? 'ti' : 'all';
  const parts = words.map((w) => `${field}:${w}`);
  if (from || to) {
    const stamp = (d, tail) => `${String(d).replace(/-/g, '')}${tail}`;
    parts.push(`submittedDate:[${stamp(fullDateBound(from, 'start') || '1991-01-01', '0000')} TO ${stamp(fullDateBound(to, 'end') || '2100-12-31', '2359')}]`);
  }
  const params = {
    search_query: parts.length ? parts.join(' AND ') : 'all:*',
    start: String((page - 1) * perPage),
    max_results: String(perPage),
    sortBy: sort === 'new' || sort === 'old' ? 'submittedDate' : 'relevance',
  };
  if (sort === 'old') params.sortOrder = 'ascending';
  url.search = new URLSearchParams(params);
  return url;
}

const xmlText = (block, tag) => {
  const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(block);
  return m ? decodeEntities(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : '';
};

/** One arXiv Atom entry as a row. arXiv has no DOI for most preprints, so its own id is the id. */
export function arxivRow(block) {
  const title = xmlText(block, 'title');
  const id = xmlText(block, 'id');
  const published = xmlText(block, 'published');
  if (!title || !id) return null;
  const abs = /arxiv\.org\/abs\/([^<\s]+)/.exec(id);
  // arXiv ids carry a version suffix (2304.01234v2); the record is the paper, not the version.
  const key = (abs ? abs[1] : id).replace(/v\d+$/, '');
  const authors = [...block.matchAll(/<name>([\s\S]*?)<\/name>/g)].map((m) => m[1].trim()).filter(Boolean);
  const date = /^\d{4}-\d{2}-\d{2}/.test(published) ? published.slice(0, 10) : '';
  return {
    id: `arxiv:${key}`,
    doi: '',
    title,
    date,
    year: date ? date.slice(0, 4) : '',
    type: 'preprint',
    source: 'arXiv',
    sources: ['arXiv'],
    journal: 'arXiv',
    author: authors[0] || '',
    authorCount: authors.length,
    authorList: authors.slice(0, 20),
    cited: 0,
    abstract: xmlText(block, 'summary').slice(0, 1200),
    url: `https://arxiv.org/abs/${key}`,
    oa: { url: `https://arxiv.org/pdf/${key}`, license: '', version: 'preprint' },
  };
}

function crossrefRow(item) {
  const doi = normalizeDoi(item?.DOI);
  const title = text(asArray(item?.title)[0]);
  const type = typeof item?.type === 'string' ? item.type : '';
  if (!doi || !title || !CROSSREF_TYPES.has(type)) return null;
  const parts = asArray(item?.issued?.['date-parts']?.[0] ?? item?.published?.['date-parts']?.[0]);
  const date = dateString(...parts);
  const authors = asArray(item?.author).map((a) => text(a?.family || a?.name)).filter(Boolean);
  return {
    id: `doi:${doi}`,
    doi,
    title,
    date,
    year: date ? date.slice(0, 4) : '',
    type,
    source: 'Crossref',
    sources: ['Crossref'],
    journal: text(asArray(item?.['container-title'])[0]),
    author: authors[0] || '',
    authorCount: authors.length,
    authorList: authors.slice(0, 20),
    cited: Number(item?.['is-referenced-by-count'] || 0),
    abstract: text(item?.abstract).slice(0, 1200),
    url: doiUrl(doi),
    oa: null,
    ...crossrefRetraction(item),
  };
}

/* A retraction is the one field of a record that changes what the record means. Each
   register states it in its own place, so it is read where it is stated and carried on
   the row: a retracted paper shown as live evidence is the worst thing this page could
   do, worse than showing nothing. "corrected" is kept separately, because an erratum
   leaves the finding standing while a retraction does not. */
function crossrefRetraction(item) {
  const updates = asArray(item?.['update-to']);
  const relations = item?.relation || {};
  const retracted = updates.some((u) => String(u?.type || '').toLowerCase() === 'retraction')
    || asArray(relations['is-retracted-by']).length > 0
    || String(item?.type || '').toLowerCase() === 'retraction';
  const corrected = updates.some((u) => /^(correction|erratum)$/i.test(String(u?.type || '')))
    || asArray(relations['is-corrected-by']).length > 0;
  return { retracted, corrected };
}
function openAlexRetraction(item) {
  return { retracted: item?.is_retracted === true, corrected: false };
}
function europePmcRetraction(item) {
  const types = asArray(item?.pubTypeList?.pubType).map((t) => String(t).toLowerCase());
  const corrections = asArray(item?.commentCorrectionList?.commentCorrection)
    .map((c) => String(c?.type || '').toLowerCase());
  return {
    retracted: types.some((t) => t === 'retracted publication' || t === 'retraction of publication')
      || corrections.some((t) => t.includes('retract')),
    corrected: corrections.some((t) => t.includes('erratum') || t.includes('correct')),
  };
}

/* OpenAlex stores an abstract as a word-to-positions map. Putting it back in
   order is the only way to read it; without this the row shows a title and no
   abstract even though the source had one. */
function rebuildAbstract(index) {
  if (!index || typeof index !== 'object') return '';
  const slots = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const at of asArray(positions)) {
      if (Number.isInteger(at) && at >= 0) slots[at] = word;
    }
  }
  if (!slots.length) return '';
  return text(slots.filter((w) => typeof w === 'string').join(' '));
}

function openAlexRow(item) {
  const doi = normalizeDoi(item?.doi);
  const title = text(item?.display_name);
  const type = typeof item?.type === 'string' ? item.type : '';
  if (!doi || !title || !OPENALEX_TYPES.has(type)) return null;
  const date = /^\d{4}(-\d{2}-\d{2})?$/.test(String(item?.publication_date || '')) ? String(item.publication_date) : '';
  const oa = item?.best_oa_location;
  const authors = asArray(item?.authorships).map((a) => text(a?.author?.display_name)).filter(Boolean);
  return {
    id: `doi:${doi}`,
    doi,
    title,
    date,
    year: date ? date.slice(0, 4) : '',
    type,
    source: 'OpenAlex',
    sources: ['OpenAlex'],
    journal: text(item?.primary_location?.source?.display_name),
    author: authors[0] || '',
    authorCount: authors.length,
    authorList: authors.slice(0, 20),
    cited: Number(item?.cited_by_count || 0),
    abstract: rebuildAbstract(item?.abstract_inverted_index).slice(0, 1200),
    url: doiUrl(doi),
    oa: oa && (oa.pdf_url || oa.landing_page_url)
      ? { url: String(oa.pdf_url || oa.landing_page_url), license: oa.license || '', version: oa.version || '' }
      : null,
    ...openAlexRetraction(item),
  };
}

/** Merge duplicates without inventing a publication date or its source. */
export function mergeRows(...providers) {
  const byId = new Map();
  let duplicates = 0;
  for (const row of providers.flat()) {
    if (!row) continue;
    const evidence = row.dateEvidence || (publishedInterval(row.date)
      ? [{ source: row.source || row.sources[0], date: row.date }]
      : []);
    const seen = byId.get(row.id);
    if (!seen) {
      byId.set(row.id, { ...row, dateEvidence: [...evidence] });
      continue;
    }
    duplicates += 1;
    seen.sources = [...new Set([...seen.sources, ...row.sources])];
    seen.dateEvidence.push(...evidence);
    if (!seen.oa && row.oa) seen.oa = row.oa;
    if (!seen.abstract && row.abstract) seen.abstract = row.abstract;
    if (!seen.journal && row.journal) seen.journal = row.journal;
    if (!seen.cited && row.cited) seen.cited = row.cited;
    /* One register saying retracted is enough: the flag is not a vote. */
    if (row.retracted) seen.retracted = true;
    if (row.corrected) seen.corrected = true;
  }
  for (const row of byId.values()) reconcileDate(row);
  return { rows: [...byId.values()], duplicates };
}

function reconcileDate(row) {
  // Calendar years, months and days are nested or disjoint. When they agree,
  // report the narrowest observed interval, not a date inferred from a bound.
  const evidence = row.dateEvidence;
  const unique = new Map(evidence.map((claim) => [JSON.stringify([claim.source, claim.date]), claim]));
  row.dateEvidence = [...unique.values()];
  const ordered = [...row.dateEvidence].sort((a, b) => b.date.length - a.date.length);
  const preferred = ordered[0]?.date || '';
  const interval = publishedInterval(preferred);
  const conflict = interval && ordered.some(({ date }) => {
    const [start, end] = publishedInterval(date);
    return start > interval[0] || end < interval[1];
  });
  row.dateStatus = conflict ? 'conflicting' : preferred ? 'known' : 'unknown';
  row.date = conflict ? '' : preferred;
  row.year = row.date.slice(0, 4);
  row.dateSources = row.date ? ordered.filter(({ date }) => date === row.date).map(({ source }) => source) : [];
}

/** DataCite returns public DOI metadata, not full text or patent documents. */
const DC_TYPES = {
  JournalArticle: ['journal-article', 'journal-article'],
  ConferencePaper: ['proceedings-article', 'conference-paper'],
  BookChapter: ['book-chapter', 'book-chapter'],
  Preprint: ['posted-content', 'preprint'],
  Report: ['report', 'report'],
  Dissertation: ['dissertation', 'dissertation'],
};
export function dataCiteUrl({ query, from, to, page, perPage, sort, type, mode }) {
  const url = new URL('https://api.datacite.org/dois');
  const terms = String(query || '').trim().split(/\s+/).filter(Boolean).map((w) => JSON.stringify(w));
  const field = mode === 'title' ? 'titles.title:' : '';
  const filters = [field + '(' + terms.join(' AND ') + ')'];
  if (from || to) filters.push('publicationYear:[' + (from ? from.slice(0,4) : '*') + ' TO ' + (to ? to.slice(0,4) : '*') + ']');
  url.search = new URLSearchParams({
    query: filters.join(' AND '),
    'page[size]': String(perPage),
    'page[number]': String(page),
    'resource-type-id': Object.values(DC_TYPES).filter(([key]) => !type || key === type).map(([, id]) => id).join(','),
    /* descriptions is where DataCite keeps the abstract. It is not returned
       unless it is named here, which is why every DataCite row used to arrive
       with an empty abstract. */
    'fields[dois]': 'doi,titles,types,dates,publicationYear,creators,publisher,citationCount,descriptions',
    sort: {new:'-published', old:'published', cited:'-citation-count'}[sort] || 'relevance',
  });
  return url;
}

function dataCiteRow(record, params) {
  const item = record?.attributes;
  const doi = normalizeDoi(item?.doi);
  const declared = item?.types?.resourceTypeGeneral;
  const type = Object.hasOwn(DC_TYPES, declared) ? DC_TYPES[declared][0] : '';
  const titles = asArray(item?.titles);
  const title = text((titles.find((x) => !x?.titleType) || titles[0])?.title);
  if (!doi || !title || !type || (params.type && type !== params.type)) return null;
  // Ignore registration/creation timestamps. One valid issued date supplies the
  // precision; conflicting issue dates reduce to the registered publication year
  // only when every stated date agrees with it, otherwise there is no proven date.
  const rawYear = String(item?.publicationYear || '');
  const year = /^\d{4}$/.test(rawYear) && normalizeDate(rawYear) ? rawYear : '';
  const issues = [...new Set(asArray(item?.dates).filter((x) => x?.dateType === 'Issued').map((x) => String(x.date || '')))];
  const issue = issues.length === 1 && publishedInterval(issues[0]) ? issues[0] : '';
  const sharedYear = year && issues.every((d) => publishedInterval(d) && d.slice(0,4) === year);
  const date = issue && (!year || issue.slice(0,4) === year) ? issue : sharedYear ? year : '';
  const authorList = asArray(item?.creators).map((a) => text(a?.name || a?.familyName)).filter(Boolean);
  const cite = Number(item?.citationCount);
  return {id:'doi:' + doi, doi, title, date, year:date.slice(0,4), type, source:'DataCite',
    /* DataCite has no journal, but it does have a publisher, and that is the only
       venue-like field the source gives. A blank venue on a row that has one is a
       card that says less than the record does. */
    sources:['DataCite'], journal:text(item?.publisher), author:authorList[0] || '', authorCount:authorList.length,
    authorList:authorList.slice(0,20), cited:Number.isSafeInteger(cite) && cite >= 0 ? cite : 0,
    /* DataCite hands back the abstract in descriptions, and every record in the
       three topics measured had one. Leaving it out made the row a title and a
       date when the source had a paragraph a person could judge. */
    abstract: text((asArray(item?.descriptions).find((d) => d?.descriptionType === 'Abstract') || {}).description).slice(0, 1200),
    url:doiUrl(doi), oa:null};
}

async function dataCitePage(params, fetcher) {
  const data = await fetchJson(fetcher, dataCiteUrl(params));
  if (!Array.isArray(data?.data) || !Number.isSafeInteger(data?.meta?.total) || data.meta.total < 0) {
    throw upstreamError('invalid_response');
  }
  return { rows:data.data.slice(0,params.perPage).map((r) => dataCiteRow(r,params)).filter(Boolean), total:data.meta.total };
}

function upstreamError(reason) {
  return Object.assign(new Error(reason), { reason });
}

/* How long until a source that refused us will answer again, when it says so. A
   spent daily budget is a state a reader cannot act on; "until 21:40" is. OpenAlex
   sends X-RateLimit-Reset (seconds) and a Retry-After; either is used. */
function resetSeconds(res) {
  const headers = res && res.headers;
  if (!headers || typeof headers.get !== 'function') return 0;
  const reset = Number(headers.get('x-ratelimit-reset'));
  if (Number.isFinite(reset) && reset > 0) return Math.round(reset);
  const after = String(headers.get('retry-after') || '').trim();
  const seconds = Number(after);
  if (Number.isFinite(seconds) && seconds > 0) return Math.round(seconds);
  const at = Date.parse(after);
  if (Number.isFinite(at)) {
    const diff = Math.round((at - Date.now()) / 1000);
    if (diff > 0) return diff;
  }
  return 0;
}

async function fetchJson(fetcher, url, options = {}) {
  /* The timeout is the caller's when it gives one. It used to be ignored here,
     which silently held every source to the same nine seconds: the fallbacks'
     shorter retry and the wider ceiling they were given did nothing. */
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : REQUEST_MS;
  const res = await fetcher(url, {
    /* 'manual' rather than the error mode: the Workers runtime throws on it before
       the request leaves the isolate. A 3xx is refused below. */
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
    headers: { accept: 'application/json' },
  });
  if (res.status >= 300 && res.status < 400) throw upstreamError('redirect');
  if (!res.ok) {
    /* A 404 on /works/{doi} or /dois/{doi} is the register saying it does not hold the
       number: an answer, not a failure. Read as upstream_error it made a DOI miss look
       like a register that never replied, and the page then printed "the sources did not
       answer" over a number two registers had looked up and not found. */
    const err = upstreamError(res.status === 429 ? 'rate_limited'
      : res.status === 401 || res.status === 403 ? 'access_denied'
      : res.status === 404 ? 'not_found' : 'upstream_error');
    /* Only a spent budget gets a clock. OpenAlex sends X-RateLimit-Reset on every
       response, including a 429 that only means "too fast": its body names which
       one it is. Attaching the daily reset to a one-second wait would print a
       wrong time on the page, so the body decides, and a 429 with no body keeps
       the plain wording it had. */
    if (res.status === 429) {
      let why = '';
      try {
        const body = await res.clone().json();
        why = String(body?.reason || body?.meta?.reason || '');
      } catch (e) { why = ''; }
      if (!why || why === 'daily_budget') {
        const reset = resetSeconds(res);
        if (reset) err.resetInSeconds = reset;
      }
    }
    throw err;
  }
  return res.json();
}

async function crossrefPage(params, fetcher) {
  const data = await fetchJson(fetcher, crossrefUrl(params));
  const message = data?.message;
  if (data?.status !== 'ok' || !Array.isArray(message?.items) || !Number.isFinite(Number(message?.['total-results']))) {
    throw upstreamError('invalid_response');
  }
  return { rows: message.items.map(crossrefRow).filter(Boolean), total: Number(message['total-results']) };
}

/* A DOI is fetched by its name, not searched for. Crossref serves /works/{doi}
   and DataCite serves /dois/{doi}; asking either for the number as a query string
   is how a DOI that exists came back as no records at all. */
async function crossrefDoi(doi, fetcher) {
  const url = `https://api.crossref.org/works/${doi.split('/').map(encodeURIComponent).join('/')}`;
  const data = await fetchJson(fetcher, url);
  const item = data?.message;
  if (data?.status !== 'ok' || !item || !normalizeDoi(item.DOI)) throw upstreamError('invalid_response');
  if (normalizeDoi(item.DOI) !== doi) throw upstreamError('identity_mismatch');
  if (!CROSSREF_TYPES.has(item.type)) throw upstreamError('unsupported_record');
  const row = crossrefRow(item);
  if (!row) throw upstreamError('invalid_response');
  return { rows: [row], total: 1 };
}

async function dataCiteDoi(doi, fetcher) {
  const url = `https://api.datacite.org/dois/${doi.split('/').map(encodeURIComponent).join('/')}`;
  const data = await fetchJson(fetcher, url);
  const record = data?.data;
  const attrs = record?.attributes;
  const recordId = normalizeDoi(record?.id);
  const stated = normalizeDoi(attrs?.doi || record?.id);
  if (!attrs || !recordId || !stated) throw upstreamError('invalid_response');
  if (recordId !== doi || stated !== doi) throw upstreamError('identity_mismatch');
  if (!Object.hasOwn(DC_TYPES, attrs?.types?.resourceTypeGeneral)) throw upstreamError('unsupported_record');
  // The shared converter expects the JSON:API record, not flattened attributes.
  const row = dataCiteRow({ ...record, attributes: { ...attrs, doi: stated } }, { type: '' });
  if (!row) throw upstreamError('invalid_response');
  return { rows: [row], total: 1 };
}

async function openAlexPage(params, fetcher) {
  /* The contact address comes from the deployment when it sets one, so it can be
     changed without a code change; the constant is only the fallback. It does not
     raise the budget - OpenAlex's own answer says the mailto parameter does not -
     so a spent budget stays spent until a key is activated or the network's own
     daily reset comes round. */
  const data = await fetchJson(fetcher, openAlexUrl({ ...params, contact: params.contact }));
  if (!Array.isArray(data?.results) || !Number.isFinite(Number(data?.meta?.count))) throw upstreamError('invalid_response');
  return { rows: data.results.map(openAlexRow).filter(Boolean), total: Number(data.meta.count) };
}

// Treat year/month precision as intervals; only proven-in-window records pass.
function publishedInterval(date) {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(date || ''));
  if (!m || normalizeDate(m[1]) == null) return null;
  if (m[3]) return normalizeDate(m[0]) ? [m[0], m[0]] : null;
  if (!m[2]) return [fullDateBound(m[0], 'start'), fullDateBound(m[0], 'end')];
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  const lastDay = new Date(Date.UTC(Number(m[1]), month, 0)).getUTCDate();
  return [`${m[0]}-01`, `${m[0]}-${lastDay}`];
}

/** Inclusive bounds. Missing or ambiguous dates cannot prove cutoff eligibility. */
export function applyDateWindow(rows, { from, to } = {}) {
  if (!from && !to) return { rows, dateDropped: 0, noDateDropped: 0, impreciseDateDropped: 0, conflictingDateDropped: 0 };
  const lower = fullDateBound(from, 'start');
  const upper = fullDateBound(to, 'end');
  const kept = [];
  let dateDropped = 0;
  let noDateDropped = 0;
  let impreciseDateDropped = 0;
  let conflictingDateDropped = 0;
  for (const row of rows) {
    if (row.dateStatus === 'conflicting') { dateDropped += 1; conflictingDateDropped += 1; continue; }
    const interval = publishedInterval(row.date);
    if (!interval) { noDateDropped += 1; continue; }
    const [start, end] = interval;
    if ((!lower || start >= lower) && (!upper || end <= upper)) {
      kept.push(row);
    } else {
      dateDropped += 1;
      if (start !== end && (!lower || end >= lower) && (!upper || start <= upper)) {
        impreciseDateDropped += 1;
      }
    }
  }
  return { rows: kept, dateDropped, noDateDropped, impreciseDateDropped, conflictingDateDropped };
}

// Don't match Latin 'solar' within 'solarium'. Spaces are not reliable word
// delimiters for compact East Asian text, so preserve substring search there.
const lexemes = (value) => String(value || '').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) || [];
const compact = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
function includesTitleWords(title, query) {
  const canonical = String(title || '').normalize('NFKC').toLowerCase();
  const words = new Set(lexemes(canonical));
  return lexemes(query).every((word) => words.has(word) || (compact.test(word) && canonical.includes(word)));
}

/* ---- Relevance, applied here and not left to the register -------------------
   Crossref ranks by its own idea of relevance and ORs the words, so an Arabic
   query for passive cooling in buildings put a basketball coaching paper first:
   it matched the single word "passive". A record that answers one word of a
   three-word question is not an answer, so every row has to carry a share of the
   terms before it is shown, and the rows that carry more come first. */
const AR_DIACRITICS = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

function matchWords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(AR_DIACRITICS, '')
    .replace(/[\u0623\u0625\u0622]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => w.replace(/^(?:وال|بال|كال|فال|لل|ال)/, '').replace(/^(?:و|ب|ك|ف|ل)/, ''))
    .filter((w) => w.length >= 2);
}

function queryTerms(query) {
  const seen = new Set();
  return matchWords(query).filter((w) => w.length >= 3 && !seen.has(w) && seen.add(w));
}

/** How many of the question's distinct terms a row carries, and how many in its title. */
export function relevanceOf(row, terms) {
  if (!terms.length) return { terms: 1, titleHits: 0 };
  const title = matchWords(row && row.title);
  const body = matchWords([row && row.journal, row && row.abstract, row && row.author].filter(Boolean).join(' '));
  let matched = 0;
  let titleHits = 0;
  for (const term of terms) {
    const core = term.length > 4 ? term.slice(0, Math.max(4, term.length - 1)) : term;
    if (title.some((w) => w.includes(core))) { matched += 1; titleHits += 1; }
    else if (body.some((w) => w.includes(core))) matched += 1;
  }
  return { terms: matched, titleHits };
}

/**
 * Keep the rows that carry enough of the question, best first. `enough` is a
 * share of the terms, not all of them, and it counts distinct terms: a paper
 * that says "passive cooling" and "building" is an answer, one that says only
 * "passive" is not. The count left out is returned, never hidden.
 */
export function applyRelevance(rows, query) {
  const terms = queryTerms(query);
  if (terms.length < 2) return { rows, relevanceDropped: 0, terms };
  const need = Math.max(2, Math.ceil(terms.length * 0.6));
  const scored = rows.map((row, i) => ({ row, i, ...relevanceOf(row, terms) }));
  const kept = scored.filter((x) => x.terms >= need);
  kept.sort((a, b) => (b.terms - a.terms) || (b.titleHits - a.titleHits) || (a.i - b.i));
  return { rows: kept.map((x) => x.row), relevanceDropped: rows.length - kept.length, terms };
}

export function futureDated(row, now = new Date()) {
  // In keyword searches exclude only records known to start after today (UTC).
  // A current year or current month alone cannot establish a future date.
  const interval = publishedInterval(row?.date) || publishedInterval(row?.year);
  return !!interval && interval[0] > now.toISOString().slice(0, 10);
}

async function arxivPage(params, fetcher) {
  /* arXiv holds preprints. Asking it for journal articles or book chapters and
     showing what comes back is how fifty solar-physics preprints appeared under
     a mango-dryer search. An honest zero is the right answer. */
  if (params.type && params.type !== 'any' && params.type !== 'preprint') {
    return { rows: [], total: 0 };
  }
  const res = await fetcher(arxivUrl(params), {
    redirect: 'manual',
    signal: AbortSignal.timeout(REQUEST_MS),
    headers: { accept: 'application/atom+xml' },
  });
  if (res.status >= 300 && res.status < 400) throw upstreamError('redirect');
  if (!res.ok) throw upstreamError(res.status === 429 ? 'rate_limited' : 'upstream_error');
  const xml = await res.text();
  const blocks = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1]);
  const total = Number((/<opensearch:totalResults[^>]*>(\d+)</.exec(xml) || [])[1] || blocks.length);
  return { rows: blocks.map(arxivRow).filter(Boolean), total };
}

/* ---- Semantic Scholar, the fallback behind OpenAlex ------------------------
   OpenAlex meters unkeyed callers on a small daily budget shared per network and
   answers 429 when it is spent. The page said so honestly, but it lost a source
   and the results went thin, which reads as broken even when the page explains
   why. Semantic Scholar's graph API takes a basic query with no key and returns
   the title, abstract, year, venue, authors, citation count and the DOI - the
   same shape the other sources are normalised into. It is asked only when
   OpenAlex returned nothing or said it was out of budget, so a working OpenAlex
   costs it nothing. */
const S2_TYPES = {
  JournalArticle: 'journal-article',
  Conference: 'proceedings-article',
  Review: 'journal-article',
  CaseReport: 'journal-article',
  Editorial: 'journal-article',
  BookSection: 'book-chapter',
  Book: 'book-chapter',
};

export function semanticUrl({ query, page, perPage }) {
  const url = new URL('https://api.semanticscholar.org/graph/v1/paper/search');
  url.search = new URLSearchParams({
    query,
    limit: String(Math.min(Math.max(perPage, 1), 100)),
    offset: String(Math.max((page - 1) * perPage, 0)),
    fields: 'title,abstract,year,venue,authors,citationCount,externalIds,publicationTypes,publicationDate',
  });
  return url;
}

function semanticRow(item, params) {
  const doi = normalizeDoi(item?.externalIds?.DOI);
  const title = text(item?.title);
  const year = /^\d{4}$/.test(String(item?.year || '')) ? String(item.year) : '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(item?.publicationDate || '')) ? item.publicationDate : year;
  if (!doi || !title || !date) return null;
  const types = asArray(item?.publicationTypes).map((t) => S2_TYPES[t]).filter(Boolean);
  const type = types[0] || 'journal-article';
  if (params.type && type !== params.type) return null;
  const authors = asArray(item?.authors).map((a) => text(a?.name)).filter(Boolean);
  const cited = Number(item?.citationCount);
  return {
    id: `doi:${doi}`, doi, title, date, year: date.slice(0, 4), type, source: 'Semantic Scholar',
    sources: ['Semantic Scholar'], journal: text(item?.venue), author: authors[0] || '',
    authorCount: authors.length, authorList: authors.slice(0, 20),
    cited: Number.isSafeInteger(cited) && cited >= 0 ? cited : 0,
    abstract: text(item?.abstract).slice(0, 1200), url: doiUrl(doi), oa: null,
  };
}

async function semanticPage(params, fetcher) {
  /* This endpoint is generous but not fast, and it is a fallback, so it gets more
     time than the four seconds the register calls are held to. Its keyless pool is
     shared worldwide, so a 429 here is usually momentary: one retry after a short
     wait is worth more than giving up on the source. */
  let data;
  try {
    data = await fetchJson(fetcher, semanticUrl(params), { timeoutMs: 9000 });
  } catch (err) {
    if (err.reason !== 'rate_limited') throw err;
    /* The second attempt is shorter than the first: Europe PMC is already being
       asked beside this one, so a long retry here only adds to the page's wait. */
    await new Promise((r) => setTimeout(r, 1200));
    try {
      data = await fetchJson(fetcher, semanticUrl(params), { timeoutMs: 6000 });
    } catch (again) {
      /* A 429 here is not a daily budget. This pool is shared by every
         unauthenticated caller in the world and the service does not say when it
         refills, so the page must not tell a reader to come back tomorrow. The
         reason travels as its own code and the page has its own sentence for it. */
      if (again.reason === 'rate_limited') throw upstreamError('shared_pool');
      throw again;
    }
  }
  if (!Array.isArray(data?.data)) throw upstreamError('invalid_response');
  const rows = data.data.map((r) => semanticRow(r, params)).filter(Boolean);
  return { rows, total: Number.isFinite(Number(data.total)) ? Number(data.total) : rows.length };
}

/* ---- Europe PMC, the second fallback --------------------------------------
   Semantic Scholar's keyless endpoint is shared by every unauthenticated caller
   in the world and answers 429 whenever that pool is busy, which is often. It is
   still the better first fallback because its coverage is general, so it gets one
   retry after a short wait. Europe PMC answers a query with no key at all and is
   asked beside it rather than after it, so a refused pool costs a line on the page
   and not the page's whole wait; for a biomedical or dental question it is the
   better index anyway. Neither is reached while OpenAlex answers. */
export function europePmcUrl({ query, page, perPage }) {
  const url = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
  url.search = new URLSearchParams({
    query,
    format: 'json',
    pageSize: String(Math.min(Math.max(perPage, 1), 100)),
    page: String(Math.max(page, 1)),
    resultType: 'core',
  });
  return url;
}

function europePmcRow(item) {
  const doi = normalizeDoi(item?.doi);
  const title = text(item?.title);
  const year = /^\d{4}$/.test(String(item?.pubYear || '')) ? String(item.pubYear) : '';
  if (!doi || !title || !year) return null;
  const authors = String(item?.authorString || '')
    .split(',').map((a) => text(a)).filter(Boolean);
  const cited = Number(item?.citedByCount);
  return {
    id: `doi:${doi}`, doi, title, date: year, year, type: 'journal-article',
    source: 'Europe PMC', sources: ['Europe PMC'], journal: text(item?.journalTitle),
    author: authors[0] || '', authorCount: authors.length, authorList: authors.slice(0, 20),
    cited: Number.isSafeInteger(cited) && cited >= 0 ? cited : 0,
    abstract: text(item?.abstractText).slice(0, 1200), url: doiUrl(doi), oa: null,
    ...europePmcRetraction(item),
  };
}

async function europePmcPage(params, fetcher) {
  /* Its own ceiling is the round's budget, not a second less. At 9 s against a
     10 s round it was giving up just before the round would have stopped it, and
     on 21 December 2026 it timed out on every probe of one query while answering
     48 to 50 rows on another minutes earlier: a slow but working source was being
     reported as silent. */
  const data = await fetchJson(fetcher, europePmcUrl(params), { timeoutMs: FALLBACK_BUDGET_MS });
  const list = data?.resultList?.result;
  if (!Array.isArray(list)) throw upstreamError('invalid_response');
  const rows = list.map(europePmcRow).filter(Boolean);
  return { rows, total: Number(data?.hitCount) || rows.length };
}

const sourceLine = (id, name, extra) => ({ id, name, kind: 'paper', status: 'ok', count: 0, returned: 0, ...extra });

async function runSource(id, name, lookup) {
  try {
    const { rows, total } = await lookup();
    return { rows, source: sourceLine(id, name, { count: total, returned: rows.length }) };
  } catch (err) {
    const reset = Number(err && err.resetInSeconds);
    return {
      rows: [],
      source: sourceLine(id, name, {
        status: 'failed',
        reason: err.reason || (err.name === 'TimeoutError' ? 'timeout' : 'request_failed'),
        ...(Number.isFinite(reset) && reset > 0 ? { resetInSeconds: Math.round(reset) } : {}),
      }),
    };
  }
}

/** Chronological order of the records actually loaded, not of an entire index. */
export function orderLoadedPapers(rows, sort) {
  if (sort !== 'old' && sort !== 'new') return rows;
  const newest = sort === 'new';
  const key = (row) => {
    if (row.dateStatus === 'conflicting') return '';
    const interval = publishedInterval(row.date);
    return interval ? interval[newest ? 1 : 0] : '';
  };
  return rows.map((row) => ({ row, date: key(row) })).sort((a,b) => {
    if (!a.date || !b.date) return Number(Boolean(b.date)) - Number(Boolean(a.date));
    return (newest ? -1 : 1) * a.date.localeCompare(b.date);
  }).map(({row})=>row);
}

/**
 * One page of results from each paper source, with each source's own total and
 * its own status. `patents` is always present and always says it was not searched.
 */
/* One budget for the two fallbacks together, not one each. Measured on the live
   deployment on 21 December 2026: with two separate nine-second timeouts a query
   took 18.1 s against a page that stops waiting at 20 s. */
export const FALLBACK_BUDGET_MS = 10000;
/* The whole search has a ceiling too. The fallback budget starts when the registers
   have finished, so on a slow register phase the two stack: measured on the served
   page at 19.1 s against a page that stops waiting at 20 s. The fallbacks get what
   is left of this ceiling, up to their own budget. */
export const TOTAL_SEARCH_MS = 15000;


/* What the page says about patents, from the register's own answer. A key that is missing, a
   register that failed and a search that genuinely matched nothing are three different things
   and each gets its own words. */
export function patentsBlock(result) {
  const noKey = 'Patents are not searched on this page yet: the United States register needs an API key this deployment does not have, and every other register refuses automated search. The three links above open a public register with your query in it. Everything in this list is open publication data: Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar and Europe PMC.';
  if (result?.status === 'skipped') return { status: 'skipped', reason: result.reason || 'doi_lookup', rows: [], note: 'Patent search was not requested for this exact paper DOI.' };
  if (!result) return { status: 'needs_key', reason: 'no_keyless_patent_topic_source', rows: [], note: noKey };
  if (result.status === 'ok') {
    const rows = Array.isArray(result.rows) ? result.rows : [];
    return {
      status: 'searched',
      reason: '',
      rows,
      note: rows.length
        ? 'Patents from the United States Patent and Trademark Office, with the abstract read from the document page where one was found.'
        : 'The United States register answered and returned no match for these words. That is not a statement that no patent exists: it is one register, and it covers the United States.'
    };
  }
  if (result.status === 'failed') {
    return {
      status: 'failed',
      reason: result.reason || 'no_answer',
      rows: [],
      note: 'The patent register did not answer, so no patents are shown. This is not a statement that no patent exists.'
    };
  }
  /* One name for this state on the wire, whichever layer noticed the key was missing: the
     route passes a result from the register module, and a bare call passes nothing at all. */
  return { status: 'needs_key', reason: 'no_keyless_patent_topic_source', rows: [], note: noKey };
}

export async function searchPapers(params, fetcher = fetch, options = {}) {
  const started = Date.now();
  if (params && params.doi) {
    /* Two registers hold DOIs, and the answer says which of them knew this one.
       When neither does, the answer is that the number is not in the registers read
       here - not that the registers failed to answer, which is a different thing. */
    const [cr, dc] = await Promise.all([
      runSource('crossref', 'Crossref', () => crossrefDoi(params.doi, fetcher)),
      runSource('datacite', 'DataCite', () => dataCiteDoi(params.doi, fetcher)),
    ]);
    const { rows, duplicates } = mergeRows(cr.rows, dc.rows);
    // HTTP 404 alone is definitive absence. A wrong DOI, malformed metadata
    // or unsupported record is not a registry miss.
    const registerStates = [cr.source, dc.source].map((x) => ({
      name: x.name || x.source,
      answered: x.status === 'ok' || x.reason === 'not_found',
    }));
    const answered = registerStates.every((x) => x.answered);
    const registersAnswered = registerStates.filter((x) => x.answered).length;
    const outsideRange = [], unverifiedRangeRows = [];
    const lower = fullDateBound(params.from, 'start'), upper = fullDateBound(params.to, 'end');
    if (lower || upper) {
      for (const row of rows) {
        // The provenance of eligibility travels with the record into the dossier, not just the response.
        row.rangeFrom = params.from || '';
        row.rangeTo = params.to || '';
        const interval = publishedInterval(row.date);
        const precision = row.date?.length === 10 ? 'day' : row.date?.length === 7 ? 'month' : row.date?.length === 4 ? 'year' : '';
        if (row.dateStatus === 'conflicting' || !interval) {
          row.rangeStatus = 'unverified';
        } else if ((lower && interval[1] < lower) || (upper && interval[0] > upper)) {
          row.rangeStatus = 'outside';
          row.outsideRange = true;
          outsideRange.push({ id: row.id, date: row.date, precision });
        } else if ((!lower || interval[0] >= lower) && (!upper || interval[1] <= upper)) {
          row.rangeStatus = 'within';
        } else {
          row.rangeStatus = 'unverified';
        }
        if (row.rangeStatus === 'unverified') unverifiedRangeRows.push({ id:row.id, date: row.date || '', precision, dateStatus:row.dateStatus });
      }
    }
    return {
      query: params.query,
      doi: params.doi,
      notFound: rows.length === 0 && answered,
      lookupStatus: rows.length ? 'found' : answered ? 'not_found' : 'incomplete',
      registers: answered,
      registersAsked: registerStates.length,
      registersAnswered,
      registersIncomplete: !answered,
      registersIncompleteNames: registerStates.filter((x) => !x.answered).map((x) => x.name),
      outsideRange: outsideRange.length > 0,
      outsideRangeRows: outsideRange,
      unverifiedRangeRows,
      from: params.from,
      to: params.to,
      page: 1,
      perPage: params.perPage,
      rows,
      duplicates,
      futureDropped: 0,
      dateDropped: 0,
      noDateDropped: 0,
      impreciseDateDropped: 0,
      conflictingDateDropped: 0,
      titleDropped: 0,
      relevanceDropped: 0,
      hasMore: false,
      sources: [cr.source, dc.source],
      patents: patentsBlock({status:'skipped',reason:'doi_lookup'}),
    };
  }
  const totalMs = Number.isFinite(options.totalBudgetMs) && options.totalBudgetMs > 0
    ? options.totalBudgetMs : TOTAL_SEARCH_MS;
  const ownBudget = Number.isFinite(options.fallbackBudgetMs) && options.fallbackBudgetMs > 0
    ? options.fallbackBudgetMs : FALLBACK_BUDGET_MS;
  /* No floor under the remaining time: when the registers have used nearly all of
     it, the round answers at once with whatever has arrived and names the rest. */
  const fallbackBudgetMs = Math.max(0, Math.min(ownBudget, totalMs - (Date.now() - started)));
  const [cr, oa, ax, dc] = await Promise.all([
    runSource('crossref', 'Crossref', () => crossrefPage(params, fetcher)),
    // A 429 may represent a spent shared budget. Preserve partial results
    // rather than immediately repeating the same request.
    runSource('openalex', 'OpenAlex', () => openAlexPage(params, fetcher)),
    runSource('arxiv', 'arXiv', () => arxivPage(params, fetcher)),
    runSource('datacite', 'DataCite', () => dataCitePage(params, fetcher)),
  ]);
  /* The fallback fires on the condition that actually costs coverage: OpenAlex
     answered with nothing, or answered that its budget is spent. A working
     OpenAlex means Semantic Scholar is never called. */
  const oaThin = oa.source.status !== 'ok' || oa.rows.length === 0;
  const extra = [];
  if (oaThin) {
    /* Both fallbacks are asked at the same moment, not one after the other, and
       the pair shares one budget rather than holding one each. In series their
       timeouts stacked on top of the registers' own time and the page's
       twenty-second wait: on a day when both upstreams were refusing, a reader
       waited out the whole queue to be told the page had not answered. The
       trigger is unchanged - neither is asked while OpenAlex answers.
       When the shared budget runs out the round is not thrown away: whatever has
       already arrived is kept, and the source that was still working gets its own
       line saying it was too slow. A page with the records that did arrive and an
       honest line beats a page that waits and then says nothing. */
    const slots = [];
    const ask = (id, name, lookup) => {
      const slot = { id, name, value: null };
      slots.push(slot);
      return runSource(id, name, lookup).then((r) => { slot.value = r; return r; });
    };
    const pair = Promise.all([
      ask('semanticscholar', 'Semantic Scholar', () => semanticPage(params, fetcher)),
      ask('europepmc', 'Europe PMC', () => europePmcPage(params, fetcher)),
    ]);
    let timer;
    const spent = new Promise((resolve) => { timer = setTimeout(() => resolve(null), fallbackBudgetMs); });
    const settled = await Promise.race([pair, spent]);
    clearTimeout(timer);
    if (settled) {
      extra.push(...settled);
    } else {
      extra.push(...slots.map((slot) => slot.value || {
        rows: [],
        source: sourceLine(slot.id, slot.name, { status: 'failed', reason: 'timeout' }),
      }));
    }
  }
  const merged = mergeRows(cr.rows, oa.rows, ax.rows, dc.rows, ...extra.map((e) => e.rows));
  // Crossref and OpenAlex both carry records whose issued date sits decades ahead:
  // a 2103 or 2116 is a registry error, and showing it as a publication date makes
  // the page look broken. Those records are left out and counted, never shown.
  const kept = merged.rows.filter((row) => !futureDated(row));
  const futureDropped = merged.rows.length - kept.length;

  /* The dates a person chose are applied to every merged row, not only to the
     providers that honour them. arXiv ignored the window entirely, which is how a
     2026 preprint appeared under a 2020 cutoff. The boundary is inclusive at both
     ends: a record dated the cutoff day stays. A record with no date cannot be
     placed inside a window, so it is left out and counted separately. */
  const window = applyDateWindow(kept, { from: params.from, to: params.to });
  /* Title mode has to change what is returned, not only what is asked for. A provider
     that matches the term in an abstract still returns the record, so the filter is
     applied to the rows as well as to the query. */
  const titled = params.mode === 'title'
    ? window.rows.filter((row) => includesTitleWords(row.title, params.query))
    : window.rows;
  const titleDropped = window.rows.length - titled.length;
  // Provider sort order applies separately to each source page. Apply the chosen
  // chronology again after union/filtering, without changing source claims or
  // pretending an imprecise date is an exact day. Unknown dates follow known.
  /* The question's own words decide what is shown, after the register has had its
     say. Without this the top hit for an Arabic query was a basketball paper. */
  const relevant = params.mode === 'title' ? { rows: titled, relevanceDropped: 0 } : applyRelevance(titled, params.query);
  const finalRows = orderLoadedPapers(relevant.rows, params.sort);
  const dateDropped = window.dateDropped;
  const noDateDropped = window.noDateDropped;
  const sources = [cr.source, oa.source, ax.source, dc.source, ...extra.map((e) => e.source)];
  const allFailed = sources.every((x) => x.status === 'failed');
  return {
    query: params.query,
    from: params.from,
    to: params.to,
    page: params.page,
    perPage: params.perPage,
    rows: finalRows,
    duplicates: merged.duplicates,
    futureDropped,
    dateDropped,
    noDateDropped,
    impreciseDateDropped: window.impreciseDateDropped,
    conflictingDateDropped: window.conflictingDateDropped,
    titleDropped,
    relevanceDropped: relevant.relevanceDropped,
    hasMore: !allFailed && (finalRows.length === params.perPage
      || sources.some((source) => source.count > params.page * params.perPage)),
    sources,
    /* Patents are a second register with its own status, so a reader who searched for an
       invention never assumes these rows covered patents too. The block is built from whatever
       the patent register returned: rows when a key exists, and the reason when it does not. */
    patents: patentsBlock(options.patents),
  };
}
