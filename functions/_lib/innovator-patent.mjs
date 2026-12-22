/**
 * An exact publication number, answered by the EPO Publication Server.
 *
 * This is a lookup, not a search: it takes a number a person already has and
 * returns the record the European Patent Office publishes for it. The server is
 * public and keyless, and it answers one document per request. There is no
 * topic search here, and the page says so in its own words.
 */

const UA = 'AtlasWorkbench/1.0 (+https://atlasworkbench.pages.dev/sources/)';

/* Kinds to try when a person gives a number without one. A1 is the usual
   application, A2 a second filing, B1 a granted patent. Three requests at most,
   stopping at the first that answers. */
export const KINDS = ['A1', 'A2', 'B1'];

/** The number and kind the Publication Server takes, or null when it is not one. */
export function parsePublicationNumber(raw) {
  const s = String(raw == null ? '' : raw).toUpperCase().replace(/[\s\-/]/g, '');
  const m = /^(?:EP)?(\d{7})([A-Z]\d)?$/.exec(s);
  if (!m) return null;
  return { number: m[1], kind: m[2] || '' };
}

export function documentUrl(number, kind, format = 'xml') {
  return `https://data.epo.org/publication-server/rest/v1.2/patents/EP${number}NW${kind}/document.${format}`;
}

const tagText = (xml, tag) => {
  const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(xml);
  return m ? m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
};

/** The fields this page shows, taken from the document header. */
export function parseDocument(xml) {
  if (typeof xml !== 'string' || !xml.includes('ep-patent-document')) return null;
  const root = /<ep-patent-document\b([^>]*)>/.exec(xml);
  const attr = (name) => {
    const m = root && new RegExp(`${name}="([^"]*)"`).exec(root[1]);
    return m ? m[1] : '';
  };
  /* The title sits in B540 as one B542 per language, each preceded by its B541
     code. English first; any language beats an empty title. */
  let title = '';
  const b540 = /<B540>([\s\S]*?)<\/B540>/.exec(xml);
  if (b540) {
    const pairs = [...b540[1].matchAll(/<B541>([^<]*)<\/B541>\s*<B542>([\s\S]*?)<\/B542>/g)];
    const en = pairs.find((p) => /^en$/i.test(p[1].trim()));
    title = (en ? en[2] : (pairs[0] || [])[2] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const date = attr('date-publ');
  const number = attr('doc-number');
  const kind = attr('kind');
  /* The applicant block holds a name, an internal id, a reference and a full
     postal address. Only the name belongs on the page. */
  const b710 = tagText(xml, 'B710');
  const snm = /<snm>([\s\S]*?)<\/snm>/.exec(xml);
  const applicant = (snm ? snm[1] : b710).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!number || !title) return null;
  return {
    number,
    kind,
    publication: number && kind ? `EP${number}${kind}` : '',
    date: /^\d{8}$/.test(date) ? `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}` : '',
    title,
    applicant,
    source: 'European Patent Office',
  };
}

/**
 * Look one number up. Never throws: every failure is a reason the page can
 * print, because "the register did not answer" and "there is no such document"
 * are different sentences and this page must not confuse them.
 */
export async function lookupPublication(raw, fetcher = fetch, timeoutMs = 8000) {
  const parsed = parsePublicationNumber(raw);
  if (!parsed) return { ok: false, reason: 'not_a_number', tried: [] };
  const kinds = parsed.kind ? [parsed.kind] : KINDS;
  const tried = [];
  for (const kind of kinds) {
    const url = documentUrl(parsed.number, kind, 'xml');
    let res;
    try {
      res = await fetcher(url, {
        headers: { accept: 'application/xml', 'user-agent': UA },
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined,
      });
    } catch (err) {
      return { ok: false, reason: 'unreachable', tried };
    }
    tried.push({ kind, status: res.status });
    if (res.status === 429) return { ok: false, reason: 'rate_limited', tried };
    if (!res.ok) continue;
    let xml = '';
    try { xml = await res.text(); } catch (err) { return { ok: false, reason: 'unreadable', tried }; }
    const record = parseDocument(xml);
    if (!record) return { ok: false, reason: 'unreadable', tried };
    return {
      ok: true,
      record,
      url: documentUrl(parsed.number, record.kind || kind, 'html'),
      tried,
    };
  }
  return { ok: false, reason: 'no_document', tried };
}
