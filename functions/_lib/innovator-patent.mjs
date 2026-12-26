/**
 * An exact publication number, answered by the EPO Publication Server.
 *
 * This is a lookup, not a search: it takes a number a person already has and
 * returns the record the European Patent Office publishes for it. The server is
 * public and keyless, and it answers one document per request. There is no
 * topic search here, and the page says so in its own words.
 */

import {readEpoRootPrefix} from './innovator-epo-header.mjs';

const UA = 'AtlasWorkbench/1.0 (+https://atlasworkbench.pages.dev/sources/)';
export const XML_MAX_BYTES = 8 * 1024 * 1024;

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

// This reader only uses the publication header. Decode standard XML entities once;
// never resolve external entities or DTDs.
const xmlText = text => String(text || '').replace(/<[^>]+>/g,' ')
  .replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi,(whole,key)=>{
    const known={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
    if(Object.hasOwn(known,key)) return known[key];
    if(key[0]!=='#') return whole;
    const n=key[1]==='x'?Number.parseInt(key.slice(2),16):Number(key.slice(1));
    return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):whole;
  }).replace(/\s+/g,' ').trim();
function dateOf(raw) {
  if(!/^(?!0000)\d{8}$/.test(raw)) return '';
  const iso=raw.slice(0,4)+'-'+raw.slice(4,6)+'-'+raw.slice(6,8);
  const t=Date.parse(iso+'T00:00:00Z');
  return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===iso?iso:'';
}
async function boundedXml(res) {
  const declared=Number(res.headers?.get('content-length') || 0);
  if(declared>XML_MAX_BYTES) {try {await res.body?.cancel();} catch{} throw Error('oversized XML');}
  // Test adapters may provide text() only. The network path streams with a pre-parse cap.
  if(!res.body?.getReader) {
    const text=await res.text();
    if(new TextEncoder().encode(text).length>XML_MAX_BYTES) throw Error('oversized XML');
    return text;
  }
  const reader=res.body.getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  let size=0,text='';
  try {
    for(;;) {
      const {done,value}=await reader.read();
      if(done) return text+decoder.decode();
      size+=value.byteLength;
      if(size>XML_MAX_BYTES) throw Error('oversized XML');
      text+=decoder.decode(value,{stream:true});
    }
  } catch(error) {
    try{await reader.cancel();}catch{}
    throw error;
  } finally { reader.releaseLock(); }
}

/** The fields this page shows, taken from the document header. */
export function parseDocument(xml) {
  const root = readEpoRootPrefix(xml);
  if (root.status !== 'ready') return null;
  const attr = name => root.attrs[name] || '';
  // Parse bibliographic fields only inside the verified root. Comment/CDATA
  // text is not an applicant or title, and no external entities are resolved.
  let invalidComment = false;
  const body = xml.slice(root.end).replace(/<!--[\s\S]*?-->/g, comment => {
    const contents = comment.slice(4,-3);
    if (contents.includes('--') || contents.endsWith('-')) invalidComment = true;
    return '';
  }).replace(/<!\[CDATA\[[\s\S]*?\]\]>/g,'');
  const closing = /<\/ep-patent-document>[\t\r\n ]*$/.exec(body);
  if (invalidComment || body.includes('<!--') || body.includes('<![CDATA[') || !closing) return null;
  const interior = body.slice(0,closing.index);
  // A second document is not bibliographic data for the requested one. Require
  // the genuine SDOBI block as the first child; do not search later claims or PIs.
  // No processing instructions or declarations are needed for bibliographic
  // metadata. A fake tag inside an instruction must never become a real field.
  if (interior.includes('<?') || /<!\s*(?:DOCTYPE|ENTITY)/i.test(interior)) return null;
  if (/<\/?ep-patent-document(?:[\t\r\n >])/.test(interior)) return null;
  const header = /^[\t\r\n ]*<SDOBI(?:[\t\r\n ]+[^<>]*)?>([\s\S]*?)<\/SDOBI>/.exec(interior)?.[1] || '';
  /* The title sits in B540 as one B542 per language, each preceded by its B541
     code. English first; any language beats an empty title. */
  let title = '';
  const b540 = /<B540>([\s\S]*?)<\/B540>/.exec(header);
  if (b540) {
    const pairs = [...b540[1].matchAll(/<B541>([^<]*)<\/B541>\s*<B542>([\s\S]*?)<\/B542>/g)];
    const en = pairs.find((p) => /^en$/i.test(p[1].trim()));
    title = xmlText(en ? en[2] : (pairs[0] || [])[2] || '');
  }
  const date = attr('date-publ');
  const number = attr('doc-number');
  const kind = attr('kind');
  /* The applicant block holds a name, an internal id, a reference and a full
     postal address. Only the name belongs on the page. */
  const b710 = /<B710\b[^>]*>([\s\S]*?)<\/B710>/.exec(header);
  const snm = b710 && /<snm\b[^>]*>([\s\S]*?)<\/snm>/.exec(b710[1]);
  const applicant = xmlText(snm ? snm[1] : '');
  if (attr('country') !== 'EP' || !/^\d{7}$/.test(number) || !/^[A-Z]\d$/.test(kind) || !title) return null;
  return {
    number,
    kind,
    publication: number && kind ? `EP${number}${kind}` : '',
    date: dateOf(date),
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
        // Workers rejects the error redirect mode before sending the request.
        redirect: 'manual',
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined,
      });
    } catch (err) {
      return { ok: false, reason: 'unreachable', tried };
    }
    tried.push({ kind, status: res.status });
    // Never follow a Location, even when the body appears to be valid XML.
    if (res.status >= 300 && res.status < 400) {
      try { await res.body?.cancel(); } catch {}
      return { ok: false, reason: 'unreachable', tried };
    }
    if (res.status === 429) return { ok: false, reason: 'rate_limited', tried };
    if (res.status === 404) continue;
    if (!res.ok) return { ok: false, reason: 'unreachable', tried };
    if (res.headers?.get && !/^(?:application|text)\/xml(?:;|$)/i.test(res.headers.get('content-type') || '')) {
      try { await res.body?.cancel(); } catch {}
      return { ok: false, reason: 'unreadable', tried };
    }
    let xml = '';
    try { xml = await boundedXml(res); } catch (err) { return { ok: false, reason: 'unreadable', tried }; }
    const record = parseDocument(xml);
    if (!record || record.number !== parsed.number || record.kind !== kind) return { ok: false, reason: 'unreadable', tried };
    return {
      ok: true,
      record,
      url: documentUrl(parsed.number, record.kind || kind, 'html'),
      tried,
    };
  }
  return { ok: false, reason: 'no_document', tried };
}
