/**
 * Full text for a selected record, so a description can be derived from the
 * document instead of invented from a title.
 *
 * Two free, keyless routes, tried in order:
 *   1. Europe PMC full-text XML for open-access articles that have a PMC copy.
 *      This is the whole body text plus the figure list, from the archive's own API.
 *   2. OpenAlex, for the abstract and the best open-access location, when there
 *      is no PMC copy.
 *
 * What comes back is labelled: `kind` says whether this is full text, an
 * abstract, or nothing, and `via` names the archive and the URL it came from.
 * A record with only an abstract is reported as an abstract, never passed off as
 * the document. Figures come back as exact references to the source article
 * (label, caption, file name, deep link), not as copies.
 */

import { decodeEntities, normalizeDoi } from './innovator-papers.mjs';

const REQUEST_MS = 9000;
/* The Europe PMC full-text endpoint is slow, and it used to get 28 seconds of its
   own. Measured on the served site on 21 December 2026: a concept request spent
   22 seconds in this step before the model was even asked. It is now held inside
   the evidence round's own budget below, so a slow article costs its own line
   instead of the whole answer. */
const XML_REQUEST_MS = 8000;
export const MAX_TEXT = 60000;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => String(s)
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);

const squash = (s) => decode(String(s)).replace(/\s+/g, ' ').trim();

/** Turn a JATS/PMC body into readable text without its markup. */
export function jatsToText(xml) {
  const body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(xml)?.[1] ?? '';
  if (!body) return '';
  const stripped = body
    .replace(/<ref-list\b[\s\S]*?<\/ref-list>/gi, ' ')
    .replace(/<table-wrap\b[\s\S]*?<\/table-wrap>/gi, ' ')
    .replace(/<fig\b[\s\S]*?<\/fig>/gi, ' ')
    .replace(/<\/(?:title|p|list-item|caption|sec)>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ');
  return decode(stripped)
    .replace(/[ \t\f\v]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n\n')
    .slice(0, MAX_TEXT);
}

/** Every figure in the body, with its label, caption and the archive's file name. */
export function jatsFigures(xml, pmcid) {
  const body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(xml)?.[1] ?? '';
  const out = [];
  const figRe = /<fig\b([^>]*)>([\s\S]*?)<\/fig>/gi;
  let m;
  while ((m = figRe.exec(body)) !== null) {
    const attrs = m[1];
    const inner = m[2];
    const id = /\bid="([^"]+)"/i.exec(attrs)?.[1] || '';
    const plain = (fragment) => squash(String(fragment || '').replace(/<[^>]+>/g, ' '));
    const label = plain(/<label\b[^>]*>([\s\S]*?)<\/label>/i.exec(inner)?.[1]);
    const caption = plain(/<caption\b[^>]*>([\s\S]*?)<\/caption>/i.exec(inner)?.[1]).slice(0, 600);
    const file = /<graphic\b[^>]*xlink:href="([^"]+)"/i.exec(inner)?.[1] || '';
    if (!file || !/\.(?:jpe?g|png|gif|tiff?|svg)$/i.test(file)) continue;
    out.push({
      label: label || `Figure ${out.length + 1}`,
      caption,
      file,
      id,
      articleUrl: `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/`,
      figureUrl: id ? `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/figure/${id}/` : '',
    });
  }
  return out.slice(0, 8);
}

/** Rebuild an abstract from OpenAlex's inverted index. */
export function abstractFromInvertedIndex(index) {
  if (!index || typeof index !== 'object') return '';
  const slots = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const p of Array.isArray(positions) ? positions : []) {
      if (Number.isInteger(p) && p >= 0 && p < 5000) slots[p] = word;
    }
  }
  return squash(decodeEntities(slots.filter(Boolean).join(' '))).slice(0, 4000);
}

async function fetchText(fetcher, url, accept, timeout = REQUEST_MS) {
  /* The error redirect mode is legal in Node and throws in the Workers runtime
     before the request leaves the isolate, which made Crossref and OpenAlex report
     themselves unreachable. 'manual' returns the 3xx here and we refuse it. */
  const res = await fetcher(url, {
    redirect: 'manual',
    signal: AbortSignal.timeout(timeout),
    headers: { accept },
  });
  if (res.status >= 300 && res.status < 400) {
    throw Object.assign(new Error(`redirected ${res.status}`), { reason: 'redirect' });
  }
  if (!res.ok) {
    throw Object.assign(new Error(`upstream ${res.status}`), {
      reason: res.status === 429 ? 'rate_limited' : res.status === 404 ? 'not_found'
        : res.status === 401 || res.status === 403 ? 'access_denied' : 'upstream_error',
    });
  }
  return res.text();
}

async function pmcFullText(doi, fetcher) {
  const search = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
  search.search = new URLSearchParams({ query: `DOI:"${doi}"`, format: 'json', resultType: 'lite', pageSize: '1' });
  const list = JSON.parse(await fetchText(fetcher, search, 'application/json'));
  const hit = Array.isArray(list?.resultList?.result) ? list.resultList.result[0] : null;
  const pmcid = typeof hit?.pmcid === 'string' && /^PMC\d+$/.test(hit.pmcid) ? hit.pmcid : '';
  if (!pmcid || hit.inEPMC !== 'Y') return null;
  const xml = await fetchText(fetcher,
    `https://www.ebi.ac.uk/europepmc/webservices/rest/${pmcid}/fullTextXML`, 'application/xml', XML_REQUEST_MS);
  const text = jatsToText(xml);
  if (text.length < 300) return null;
  return {
    kind: 'pmc_fulltext',
    text,
    figures: jatsFigures(xml, pmcid),
    license: typeof hit.license === 'string' ? hit.license : '',
    via: { name: 'Europe PMC', url: `https://europepmc.org/article/PMC/${pmcid}`, id: pmcid },
  };
}

async function openAlexRecord(doi, fetcher) {
  const url = new URL(`https://api.openalex.org/works/doi:${doi}`);
  url.search = new URLSearchParams({
    select: 'id,doi,display_name,publication_date,best_oa_location,primary_location,abstract_inverted_index',
  });
  const data = JSON.parse(await fetchText(fetcher, url, 'application/json'));
  const abstract = abstractFromInvertedIndex(data?.abstract_inverted_index);
  const best = data?.best_oa_location || null;
  const location = best && (best.pdf_url || best.landing_page_url) ? best : null;
  return {
    abstract,
    oa: location
      ? { url: String(location.pdf_url || location.landing_page_url), license: location.license || '', version: location.version || '' }
      : null,
    via: { name: 'OpenAlex', url: `https://api.openalex.org/works/doi:${doi}`, id: data?.id || '' },
  };
}

/**
 * Resolve one record. Never throws: a provider that fails is reported in
 * `reason`, so one bad record cannot empty the whole selection.
 */
/* An arXiv abstract, for a preprint that has no DOI. The API answers one entry
   for one id and carries the summary in a <summary> element. */
export async function arxivAbstract(key, fetcher = fetch) {
  const id = String(key || '').replace(/^arxiv:/i, '');
  if (!id) return null;
  const res = await fetcher(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}&max_results=1`,
    { headers: { 'user-agent': 'AtlasWorkbench/1.0 (+https://atlasworkbench.pages.dev/sources/)' } });
  if (!res.ok) throw Object.assign(new Error('arxiv'), { reason: res.status === 429 ? 'rate_limited' : 'request_failed' });
  const xml = await res.text();
  const m = /<summary[^>]*>([\s\S]*?)<\/summary>/i.exec(xml);
  const text = m ? m[1].replace(/\s+/g, ' ').trim() : '';
  if (text.length < 40) return null;
  return { text, via: { name: 'arXiv', url: `https://arxiv.org/abs/${id}`, id } };
}

/* The shortest abstract worth sending to a model. The page uses the same
   number, because a record the page calls readable must be one this step reads. */
export const TEXT_MIN = 80;

async function resolveFromProviders(input, fetcher = fetch) {
  const doi = normalizeDoi(typeof input === 'string' ? input : input?.doi);
  const arxivKey = String((typeof input === 'object' && input && input.arxiv) || '').replace(/^arxiv:/i, '');
  if (!doi && arxivKey) {
    try {
      const got = await arxivAbstract(arxivKey, fetcher);
      if (got) return { doi: '', arxiv: arxivKey, id: `arxiv:${arxivKey}`, kind: 'abstract', text: got.text, chars: got.text.length, truncated: false, figures: [], license: '', via: got.via };
      return { doi: '', arxiv: arxivKey, id: `arxiv:${arxivKey}`, kind: 'none', reason: 'no_open_text', text: '', chars: 0, figures: [] };
    } catch (err) {
      return { doi: '', arxiv: arxivKey, id: `arxiv:${arxivKey}`, kind: 'none', reason: err.reason || 'request_failed', text: '', chars: 0, figures: [] };
    }
  }
  if (!doi) return { doi: '', kind: 'none', reason: 'invalid_doi', text: '', chars: 0, figures: [] };
  let pmc = null;
  let pmcError = '';
  try {
    pmc = await pmcFullText(doi, fetcher);
  } catch (err) {
    pmcError = err.reason || 'request_failed';
  }
  if (pmc) {
    return {
      doi,
      kind: pmc.kind,
      text: pmc.text,
      chars: pmc.text.length,
      truncated: pmc.text.length >= MAX_TEXT,
      figures: pmc.figures,
      license: pmc.license,
      via: pmc.via,
    };
  }
  try {
    const record = await openAlexRecord(doi, fetcher);
    if (record.abstract.length >= 40) {
      return {
        doi,
        kind: 'abstract',
        text: record.abstract,
        chars: record.abstract.length,
        truncated: false,
        figures: [],
        license: record.oa?.license || '',
        oa: record.oa,
        via: record.via,
      };
    }
    return {
      doi,
      kind: 'none',
      reason: pmcError === 'rate_limited' ? 'rate_limited' : 'no_open_text',
      text: '',
      chars: 0,
      figures: [],
      oa: record.oa,
      via: record.via,
    };
  } catch (err) {
    return {
      doi,
      kind: 'none',
      reason: err.reason || 'request_failed',
      text: '',
      chars: 0,
      figures: [],
    };
  }
}

/**
 * Resolve one record, then fall back to the text the page already has.
 *
 * The search result carries an abstract for many records, and the registers do
 * not always hand the same abstract back when asked again. That was the whole
 * disagreement between the badge and this step: the page promised text it could
 * see on the card, and Studio, which only ever fetched, found none and dropped
 * the record. The card's own text is now a source, used last so a real full text
 * still wins, and only when it is long enough to be worth anything.
 */
export async function resolveFullText(input, fetcher = fetch) {
  const sent = String((typeof input === 'object' && input && input.abstract) || '')
    .replace(/\s+/g, ' ').trim().slice(0, 1600);
  const out = await resolveFromProviders(input, fetcher);
  if (out && out.kind === 'none' && sent.length >= TEXT_MIN) {
    const id = out.id || (out.doi ? `doi:${out.doi}` : '');
    return {
      ...out,
      kind: 'abstract',
      text: sent,
      chars: sent.length,
      reason: '',
      via: { name: 'the record itself', url: out.oa && out.oa.url ? out.oa.url : '' },
      id,
    };
  }
  return out;
}

/* One budget for reading the ticked records, not one per record. Without it a
   slow article held the whole request: the round had no ceiling at all, and each
   record could spend 12 seconds on the search, 8 on the full text and 12 more on
   the abstract, so a request could sit for half a minute before the model was
   asked. When the budget runs out the records that were read are kept and the
   rest say they were too slow, which the page can print. */
export const EVIDENCE_BUDGET_MS = 14000;

export async function resolveAll(items, fetcher = fetch, options = {}) {
  const budgetMs = Number.isFinite(options.budgetMs) && options.budgetMs > 0 ? options.budgetMs : EVIDENCE_BUDGET_MS;
  /* A record that carries its own text is already resolved: it is a paper the
     person has, not a citation to fetch. Nothing is requested for it, and the
     array stays aligned by index so the caller reads the same order it sent. */
  const local = items.map((item) => (item && typeof item === 'object' && item.text
    ? { doi: '', arxiv: '', id: item.id || '', kind: 'text', title: item.title || '', text: String(item.text), chars: String(item.text).length, figures: [] }
    : null));
  const done = items.map((_, index) => local[index]);
  const pending = items.map((item, index) => [item, index]).filter(([, index]) => !local[index]);
  const work = Promise.all(pending.map(([item, index]) => resolveFullText(item, fetcher)
    .then((result) => { done[index] = result; return result; })));
  let timer;
  const spent = new Promise((resolve) => { timer = setTimeout(() => resolve(null), budgetMs); });
  const settled = await Promise.race([work, spent]);
  clearTimeout(timer);
  /* The results are read by index, and a record that carried its own text never
     went through the fetcher, so the aligned array is the answer either way. */
  if (settled) return done;
  return items.map((item, index) => done[index] || {
    doi: normalizeDoi(typeof item === 'string' ? item : item?.doi) || '',
    arxiv: String((typeof item === 'object' && item && item.arxiv) || '').replace(/^arxiv:/i, ''),
    id: (typeof item === 'object' && item && item.id) || '',
    kind: 'none',
    reason: 'timeout',
    text: '',
    chars: 0,
    figures: [],
  });
}
