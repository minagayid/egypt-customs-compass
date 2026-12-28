/* USPTO Open Data Portal: a real patent search, switched on by a key.
 *
 * The Patent File Wrapper search is the one register whose terms allow automated search and
 * whose access is a free account. It returns front-page data: title, number, dates, applicant,
 * inventor. It carries no abstract (docs/engineering/uspto-odp-mapping.md records that), so the
 * description is read from the document page itself, and only for the records the page will
 * actually show. Google Patents allows /patent/ in its robots.txt while disallowing its search
 * path, which is why the search happens here and the description there.
 *
 * With no key the route does not call anything and says so: a missing key is not "no patents".
 */

const SEARCH_URL = 'https://api.uspto.gov/api/v1/patent/applications/search';
const PATENT_PAGE = 'https://patents.google.com/patent/';
/* How many records a topic search brings back. Enough to fill a concept run and no more: every
   one of them costs a document fetch for its abstract. */
export const USPTO_ROWS = 8;
export const ABSTRACT_ROWS = 4;
const ABSTRACT_MAX = 1200;

export const USPTO_SCOPE = 'Granted patents and published applications from the United States Patent and Trademark Office, up to 8 records per search, with the abstract read from the document page where one was found. This is not a worldwide search: Egyptian and European filings are not in this register, and the European ones are answered by the number box below. Legal status is not checked.';

const clean = (x) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
const asArray = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);

export function usptoConfigured(env) {
  return !!(env && clean(env.USPTO_ODP_KEY));
}

/* The query the register understands. A bare word is searched across the application data; the
   title field is added because a topic search means the title and the front page, and a hit on a
   correspondence address is not a hit on the topic. */
export function usptoQuery(words) {
  const terms = String(words || '').split(/\s+/).map((w) => clean(w)).filter(Boolean).slice(0, 8);
  if (!terms.length) return '';
  return terms.map((w) => 'applicationMetaData.inventionTitle:' + w.replace(/[^\p{L}\p{N}*-]/gu, '')).filter(Boolean).join(' AND ');
}

function isoDate(value) {
  const s = clean(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

/* The bag is the array of records; its name is the one the portal documents
   (PatentFileWrapperDataBag). Anything else that arrives is treated as no rows rather than
   guessed at, because a guessed shape would print invented patents. */
export function usptoRows(payload) {
  if (!payload || typeof payload !== 'object') return [];
  const bag = payload.patentFileWrapperDataBag || payload.patentFileWrapperData || payload.results;
  return asArray(bag).filter((row) => row && typeof row === 'object');
}

export function normalizeUspto(payload) {
  const rows = [];
  for (const row of usptoRows(payload)) {
    const meta = row.applicationMetaData || {};
    const title = clean(meta.inventionTitle);
    const granted = clean(meta.patentNumber);
    const application = clean(row.applicationNumberText || meta.applicationNumberText);
    if (!title || (!granted && !application)) continue;
    /* A granted patent is cited by its patent number, an application by its application number,
       and the row says which one it is holding. */
    const number = granted ? 'US' + granted.replace(/^US/i, '') : 'US' + application.replace(/^US/i, '');
    /* Three dates, three meanings, and the row says which one it is showing. The old row took
       the first that existed and called it "date", so a filing date and a grant date looked
       the same and a reader comparing them to a cutoff was comparing the wrong thing. */
    const dates = {
      filing: isoDate(meta.filingDate),
      publication: isoDate(meta.earliestPublicationDate),
      grant: isoDate(meta.grantDate),
    };
    const date = dates.grant || dates.publication || dates.filing;
    const dateBasis = dates.grant ? 'grant' : dates.publication ? 'publication' : dates.filing ? 'filing' : '';
    /* An application number is not a publication number, and a Google Patents address built
       from the serial resolves to nothing: the number in the address has to be the publication
       number the register itself states. When it states none, there is no address to give, and
       a blank is honest where a fabricated link is not. */
    const publication = clean(meta.earliestPublicationNumber);
    const publicationNumber = publication ? 'US' + publication.replace(/^US/i, '') : '';
    const addressable = granted ? 'US' + granted.replace(/^US/i, '') : publicationNumber;
    const url = addressable
      ? 'https://patents.google.com/patent/' + encodeURIComponent(addressable) + '/en'
      : '';
    rows.push({
      id: 'patent:' + number,
      number,
      publicationNumber,
      title,
      date,
      dateBasis,
      dates,
      applicant: clean(meta.firstApplicantName),
      inventor: clean(meta.firstInventorName),
      type: granted ? 'grant' : 'application',
      kind: granted ? 'grant' : 'application',
      source: 'USPTO',
      abstract: '',
      url,
      availability: { state: 'metadata_only', exists: true, readable: null, retrieved: new Date().toISOString().slice(0, 10) }
    });
  }
  return rows;
}

/* The abstract is on the document page, in <section itemprop="abstract">. It is fetched for the
   first few rows only: one request per record is the cost of a description, and eight of them per
   search would be a rude way to treat a public site. A row whose page does not answer keeps its
   metadata and says the text was not read. */
export function abstractFromPage(html) {
  const text = String(html || '');
  const m = text.match(/<section[^>]*itemprop=["']abstract["'][^>]*>([\s\S]*?)<\/section>/i);
  if (!m) return '';
  const plain = m[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const withoutLabel = plain.replace(/^abstract\b\s*/i, '');
  return withoutLabel.length >= 80 ? withoutLabel.slice(0, ABSTRACT_MAX) : '';
}

async function readAbstract(row, fetcher) {
  try {
    const res = await fetcher(row.url, { headers: { accept: 'text/html' }, redirect: 'follow' });
    if (!res || !res.ok) return '';
    return abstractFromPage(await res.text());
  } catch {
    return '';
  }
}

/* Returns the rows plus what the page should say about them. The caller decides whether a failed
   register is a line on the page or a silent absence; this returns the state either way. */
export async function searchUspto(keywords, { fetcher = fetch, env } = {}) {
  if (!usptoConfigured(env)) {
    return { status: 'needs_key', rows: [], reason: 'no_key' };
  }
  const q = usptoQuery(keywords);
  if (!q) return { status: 'needs_key', rows: [], reason: 'no_query' };
  const url = new URL(SEARCH_URL);
  url.searchParams.set('q', q);
  url.searchParams.set('offset', '0');
  url.searchParams.set('limit', String(USPTO_ROWS));
  let payload;
  try {
    const res = await fetcher(url.toString(), {
      headers: { 'x-api-key': clean(env.USPTO_ODP_KEY), accept: 'application/json' },
      redirect: 'manual'
    });
    if (!res || !res.ok) {
      return { status: 'failed', rows: [], reason: res ? 'http_' + res.status : 'no_answer' };
    }
    payload = await res.json();
  } catch {
    return { status: 'failed', rows: [], reason: 'no_answer' };
  }
  const rows = normalizeUspto(payload).slice(0, USPTO_ROWS);
  for (let i = 0; i < Math.min(rows.length, ABSTRACT_ROWS); i++) {
    const abstract = await readAbstract(rows[i], fetcher);
    if (abstract) {
      rows[i].abstract = abstract;
      rows[i].availability = { ...rows[i].availability, state: 'text', readable: true };
    }
  }
  return { status: 'ok', rows, reason: '' };
}
