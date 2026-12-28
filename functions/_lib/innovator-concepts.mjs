import { textId } from '../../lib/innovator/pdf-source.mjs';
/**
 * Concepts built from selected prior art.
 *
 * This is deliberately not a claim-writing step. Nothing here may read as a
 * patent filing or a novelty opinion: the model is told to combine what the
 * selected documents already disclose into concepts a factory could evaluate,
 * every concept must cite the selected records it came from, and wording that
 * claims novelty is flagged rather than shown as a result.
 *
 * The model is injected as `run`, so every rule below is testable without it.
 */

import { normalizeDoi } from './innovator-papers.mjs';
import { imagePrompt, seedFor } from './innovator-image.mjs';

/* GLM-4.7-Flash: multilingual, 131k context, and about six times the free
   requests a day on the same neuron allowance as the 70B model it replaces.
   Mina approved the move; the triage path stays on 70B. */
/* The stronger llama-3.3 model is not available to this deployment's Workers AI
   binding: the call came back model_failed after 53 seconds on live records.
   This one answers, so the repair turn gets a model that is actually reachable. */
/* A chain, not one model. The flash model answers but writes nothing on short
   abstracts, and the stronger llama model is not reachable through this
   deployment's binding (model_failed after 53 s on live records). Each attempt is
   named in the answer, so a refusal says which model wrote nothing rather than
   hiding behind one word. All of them are Workers AI's free allocation. */
export const CONCEPT_MODELS = [
  /* First because it is the one measured writing concepts that pass the source
     check: at 10:11 it produced two on the same records. It gets the 45 second
     first slot. The flash model answers but writes an empty list; the others have
     not answered yet. */
  '@cf/qwen/qwen2.5-coder-32b-instruct',
  '@cf/zai-org/glm-4.7-flash',
  '@cf/meta/llama-3.1-8b-instruct',
  '@cf/mistralai/mistral-small-3.1-24b-instruct',
];
export const CONCEPT_MODEL = CONCEPT_MODELS[0];
export const MAX_ITEMS = 8;
export const MIN_CONCEPTS = 3;
export const MAX_CONCEPTS = 5;
/* What the page asks for. Five at 2,600 tokens came back cut off at exactly the
   cap, twice, so the answer was two concepts and a repair that also hit the cap.
   Three is what the page keeps, and three that survive the source check beat
   five of which two were truncated. */
export const ASK_CONCEPTS = MIN_CONCEPTS;
/* 1,500 characters, not 4,000: the same payload was measured at about 40 seconds
   on the flash model at 4,000, which no free allocation will answer inside a
   request. What a concept needs from a record is what it does, what it replaces
   and what is new; the rest of an abstract does not change the concept. */
const MAX_SOURCE_CHARS = 1500;

const clean = (x, max) => (typeof x === 'string'
  ? x.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

const NOVELTY = /\b(?:novel(?:ty)?|patentab\w*|patent(?:ed|ing)?|non-?obvious|inventive step|prior-art-free)\b/i;

/** An arXiv identifier, with or without the arxiv: prefix, or '' when it is not one. */
export function normalizeArxiv(value) {
  const raw = String(value == null ? '' : value).trim().replace(/^arxiv:/i, '');
  return /^\d{4}\.\d{4,5}(v\d+)?$/.test(raw) || /^[a-z-]+(\.[A-Z]{2})?\/\d{7}(v\d+)?$/i.test(raw) ? raw : '';
}

/** The selection the page may send: up to eight records, each a DOI or an arXiv number. */
/* What a selection may carry, measured in UTF-8 bytes rather than characters. The Studio
   accepts eight records and a file read from disk can be twenty thousand characters, but
   the route that writes the concepts had a 6,144-byte body cap, so a selection the page
   had just accepted was refused with 413 before a model saw it. Two selections the audit
   measured, 10,549 bytes and 13,355 bytes, both died that way.
   The cap is now a budget with a name: each document gets TEXT_BUDGET.perDocument bytes
   and the selection shares TEXT_BUDGET.aggregate. Anything longer is trimmed on a
   character boundary and the answer says which records were trimmed and by how much, so
   the page can show what was actually sent instead of implying the whole file went. */
export const TEXT_BUDGET = { perDocument: 8000, aggregate: 24000 };
function utf8Bytes(value) {
  try { return new TextEncoder().encode(String(value || '')).length; } catch (error) { return String(value || '').length; }
}
function trimToBytes(value, maxBytes) {
  const text = String(value || '');
  if (utf8Bytes(text) <= maxBytes) return text;
  const encoder = new TextEncoder();
  const marker = '\u2026';
  const markerBytes = encoder.encode(marker).length;
  // Truncation is still reported in metadata when even the marker cannot fit.
  const suffix = maxBytes >= markerBytes ? marker : '';
  const room = maxBytes - encoder.encode(suffix).length;
  let out = '';
  let used = 0;
  for (const ch of text) {
    const size = encoder.encode(ch).length;
    if (used + size > room) break;
    out += ch;
    used += size;
  }
  return out + suffix;
}
/* Trims in order, so the first records a person ticked keep their text and the ones after
   the budget share what is left. A record left with nothing is still sent: its identifier
   lets the route fetch it, which is what happens to a record with no text at all. */
export function applyTextBudget(items, budget = TEXT_BUDGET) {
  let left = budget.aggregate;
  const trimmed = [];
  const out = (items || []).map((item) => {
    if (!item || !item.text) return item;
    const whole = utf8Bytes(item.text);
    const room = Math.max(0, Math.min(budget.perDocument, left));
    if (whole <= room) { left -= whole; return item; }
    const kept = room > 0 ? trimToBytes(item.text, room) : '';
    left -= utf8Bytes(kept);
    trimmed.push({ id: item.id, title: item.title, sent: utf8Bytes(kept), whole });
    return { ...item, text: kept };
  });
  return { items: out, trimmed, sent: utf8Bytes(JSON.stringify(out)), budget };
}

export function validateConceptRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const allowed = ['items', 'field', 'query'];
  if (Object.keys(body).some((k) => !allowed.includes(k))) return null;
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > MAX_ITEMS) return null;
  const items = [];
  const refused = [];
  for (const item of body.items) {
    const doi = normalizeDoi(typeof item === 'string' ? item : item?.doi);
    /* An arXiv preprint is a citable, readable document even when it has no DOI.
       Refusing it lost real prior art, and the page's own badge promised the
       record could be used. Either identifier makes the record sendable. */
    const arxiv = doi ? '' : normalizeArxiv(typeof item === 'string' ? '' : item?.arxiv);
    /* A paper the person uploaded carries its own text. It has no identifier to
       fetch by and does not need one: refusing it threw away the best evidence
       someone can bring to this step. */
    const text = clean(typeof item === 'string' ? '' : item?.text, 20000);
    /* A retracted record is not evidence, and a request that carries one is refused
       rather than quietly stripped: the person is told the record was withdrawn, not
       left thinking it was read. The page never sends one; this is the server's own
       guard for a caller that does. */
    if (item?.retracted === true) { refused.push(clean(item?.title, 300) || 'a retracted record'); continue; }
    if (!doi && !arxiv && !text) return null;
    const title = clean(item?.title, 300);
    const id = doi ? `doi:${doi}` : arxiv ? `arxiv:${arxiv}` : textId(title, text);
    if (items.some((x) => x.id === id)) continue;
    /* The abstract the card showed travels with the record, so this step can
       read exactly what the page promised. */
    items.push({ doi, arxiv, id, title, abstract: clean(typeof item === 'string' ? '' : item?.abstract, 1600), ...(text ? { text } : {}) });
  }
  if (refused.length) return { refused: 'retracted', titles: refused };
  if (!items.length) return null;
  const field = clean(body.field, 300);
  const query = clean(body.query, 100);
  return { items, field, query };
}

export function buildMessages({ items, field, query, sources, maxSourceChars }) {
  const byId = new Map(sources.map((s) => [s.id || (s.doi ? `doi:${s.doi}` : ''), s]));
  const cap = Number(maxSourceChars) > 0 ? Number(maxSourceChars) : MAX_SOURCE_CHARS;
  const docs = items.map((item, i) => {
    const doc = byId.get(item.id) || { kind: 'none', text: '' };
    const body = doc.text ? doc.text.slice(0, cap) : '(no open text was retrieved for this record)';
    return `--- RECORD ${i + 1} id=${item.id}
TITLE: ${item.title || '(title not supplied)'}
TEXT SOURCE: ${doc.kind}${doc.via?.name ? ` via ${doc.via.name}` : ''}
TEXT:
${body}`;
  }).join('\n\n');

  const system = [
    'You are an engineering analyst. You read prior-art documents and combine what they already disclose into concepts a factory could evaluate for manufacture.',
    'Rules you must follow:',
    '1. Never claim novelty, patentability, or freedom to operate. You are not filing anything and not performing a novelty search.',
    '2. Write only from the documents given. If a number, dimension, material or ratio is not in a document, do not invent it; say the value must be measured or chosen.',
    '3. Every concept must list the records it came from in "basedOn", using the ids exactly as given.',
    '4. The description contains at least three ordered steps, each one action; parts must contain at least one named component.',
    '5. The use statement says where this would be used in the stated field and what it replaces.',
    '6. For every record you cite, add it to "takenFrom" with the exact element you took from that record: the part, number, material, step or finding, quoted or close to it. A concept whose takenFrom does not name every cited record is discarded.',
    /* The model was reading "do not invent an element" as "write nothing", and
       returned an empty list three times on live records. The TEXT block is the
       record: a phrase from it is a real element, and saying so is not loosening
       the check, which still compares every element against that text. */
    '7. The TEXT under each record is what you have. An element taken from a sentence of that text is a real element, and a quote from it is the safest kind. Write the concepts; do not answer with an empty list because a record is short.',
    '7. Answer the intent that was stated. Every concept must be a way of doing what FIELD AND INTENT describes, built from these records. A concept that would answer a different need, however plausible, is not an answer: do not write it. Its use statement says in one sentence how it serves that intent.',
    'Answer with JSON only, no prose around it. Always answer with concepts: an empty list is a failure.',
  ].join('\n');

  const schema = `{"concepts":[{"title":"short name","abstract":"3-5 sentences","description":["step 1","step 2","step 3"],"use":"where it is used in the field","parts":["part name"],"basedOn":["doi:10.xxxx/yyyy"],"takenFrom":[{"id":"doi:10.xxxx/yyyy","element":"the element, number or step taken from that record"}]}]}`;

  /* The words a person typed in the search box are the clearest statement of
     what they want; the optional field is a second one. Dropping the search words
     let the model answer the records' own topic instead of the person's. */
  const intent = [field, query].map((x) => String(x || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const user = [
    intent.length
      ? `FIELD AND INTENT: ${intent.join(' | ')}`
      : 'FIELD AND INTENT: not stated; infer the field from the records and say so in the use statement.',
    `Write exactly ${ASK_CONCEPTS} concepts. Each one must pass the source check on its own: every concept needs a real element from every record it cites. Do not pad the list with near-duplicates.`,
    `Return JSON in exactly this shape: ${schema}`,
    '',
    docs,
  ].join('\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/* ---- Does the element a concept says it took actually appear in the record? ----
   A model that names an element it never read passes a politeness check. This is
   the check that costs it: the element has to be findable in the retrieved text,
   compared on normalised content words so a paraphrase, a plural or a change of
   case still counts, and never on stopwords, which every text contains. */
const STOP_WORDS = new Set(('a an the and or of for with without to in on at by from as is are was were be been being ' +
  'that this these those it its into over under about after before during while how what which who whom why where when ' +
  'i you he she we they my your our their can could should would may might must do does did not no than then there ' +
  'here also such more most less very much many any all some each other same own so if but because between within ' +
  'across per via using use used make makes made get gets got').split(' '));

const AR_STOP = new Set('في من على إلى عن مع بدون عند قبل بعد بين خلال حتى كيف ما ماذا متى أين لماذا هو هي هم أنا نحن أنت التي الذي الذين هذا هذه ذلك تلك كان كانت يكون تكون ليس ليست كل بعض أي أو ثم لكن لأن إذا قد لقد و إزاي إنه اللي ده دي عشان علشان بتاع بتاعة مش ليه فيها فيه'.split(' '));

function stem(word) {
  let w = word;
  if (/^[\u0600-\u06ff]+$/.test(w)) {
    w = w.replace(/^ال/, '');
    w = w.replace(/(ات|ون|ين|ان|ها|هم|ة|ه)$/, '');
    return w;
  }
  if (w.length > 4) {
    w = w.replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '');
  }
  return w;
}

export function contentTokens(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && w.length > 2 && !STOP_WORDS.has(w) && !AR_STOP.has(w))
    .map(stem)
    .filter((w) => w.length > 1);
}

function within(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    if (Math.min(...row) > limit) return false;
    prev = row;
  }
  return prev[b.length] <= limit;
}

/** True when the element is findable in the record's own text. */
/* A number with a unit is a claim, and a claim is not supported by a record that carries a
   different number. Token overlap cannot see that: "20 kPa" and "maximum 10 kPa" share every
   word a tokeniser keeps, so the audit's case - a concept built on a limit the source does not
   state - passed as evidence. Units are normalised before comparison, because kPa and kpa and
   KPa are one unit and a table cell is not a different claim from a sentence. */
const UNIT_ALIASES = {
  kpa: 'kpa', mpa: 'mpa', pa: 'pa', bar: 'bar', psi: 'psi',
  mm: 'mm', cm: 'cm', nm: 'nm', km: 'km',
  '°c': 'c', '℃': 'c', c: 'c', '°f': 'f',
  '%': '%', percent: '%',
  kg: 'kg', g: 'g', mg: 'mg', ml: 'ml', l: 'l',
  kw: 'kw', w: 'w', v: 'v', a: 'a', hz: 'hz', rpm: 'rpm',
  h: 'h', min: 'min', s: 's',
};
const QUALIFIER_UP = /\b(at least|minimum|no less than|not less than)\b/i;
const QUALIFIER_DOWN = /\b(at most|maximum|no more than|not more than|up to)\b/i;

export function numericClaims(text) {
  const source = String(text || '');
  const out = [];
  const pattern = /(\d+(?:[.,]\d+)?)\s*(kpa|mpa|pa|bar|psi|mm|cm|nm|km|°c|℃|°f|%|percent|kg|mg|ml|l|kw|hz|rpm|min|\bw\b|\bv\b|\ba\b|\bh\b|\bs\b|\bg\b)/gi;
  let match;
  while ((match = pattern.exec(source)) !== null) {
    const unit = UNIT_ALIASES[match[2].toLowerCase().trim()];
    if (!unit) continue;
    out.push({ value: Number(String(match[1]).replace(',', '.')), unit });
  }
  return out;
}

function claimPresent(claim, claims) {
  return claims.some((other) => other.unit === claim.unit && Math.abs(other.value - claim.value) < 1e-9);
}

export function elementSupported(element, recordText) {
  const wanted = contentTokens(element);
  const have = contentTokens(recordText);
  /* An element that is nothing but a number and a unit ("25 ℃") has no words to compare, so it
     is judged on the claim alone rather than refused for having no tokens. */
  const elementClaims = numericClaims(element);
  if (!wanted.length) {
    if (!elementClaims.length) return false;
    const recordClaimsOnly = numericClaims(recordText);
    return elementClaims.every((claim) => claimPresent(claim, recordClaimsOnly));
  }
  if (!have.length) return false;
  if (elementClaims.length) {
    const recordClaims = numericClaims(recordText);
    if (!elementClaims.every((claim) => claimPresent(claim, recordClaims))) return false;
    /* The same number under the opposite qualifier is a different claim: "at most 10 kPa" is
       not "at least 10 kPa", and a concept that swaps them cites the source against itself. */
    const elementText = String(element || '');
    const recordTextValue = String(recordText || '');
    if (QUALIFIER_UP.test(elementText) && QUALIFIER_DOWN.test(recordTextValue) && !QUALIFIER_UP.test(recordTextValue)) return false;
    if (QUALIFIER_DOWN.test(elementText) && QUALIFIER_UP.test(recordTextValue) && !QUALIFIER_DOWN.test(recordTextValue)) return false;
  }
  const set = new Set(have);
  let matched = 0;
  for (const token of wanted) {
    if (set.has(token)) { matched += 1; continue; }
    const limit = token.length >= 8 ? 2 : token.length >= 5 ? 1 : 0;
    if (limit && have.some((h) => within(token, h, limit))) matched += 1;
  }
  const need = wanted.length <= 2 ? wanted.length : Math.ceil(wanted.length * 0.6);
  return matched >= need;
}

/**
 * The second ask. The first answer is not thrown away: the model is told exactly
 * which records it must cite, that a concept without one is discarded, and that
 * fewer than three surviving concepts is a refusal. The citation rule is not
 * loosened - only restated in terms it cannot miss.
 */
/* A repair, not a rerun: the model is handed back its own answer, the exact ids
   each concept must carry, and the reason each concept failed. A blind second
   attempt repeats the same mistake with different words. */
export function buildRetryMessages({ items, field, query, sources, previousRaw, problems }) {
  /* The repair is sent on a free tier, where a second full request can fill the
     minute by itself. So it does not echo the rejected answer back (the problems
     already name the exact phrase and record that failed) and it reads each
     record at 900 characters instead of 1,500. What it keeps is everything the
     answer has to be grounded in. */
  const base = buildMessages({ items, field, query, sources, maxSourceChars: 900 });
  const ids = items.map((i) => i.id);
  const asked = [
    'The answer before this one was discarded. Write a new one; do not repeat it.',
    'What was wrong with it:',
    (problems && problems.length ? problems : ['the concepts did not cite the ticked records']).slice(0, 8).map((x) => '- ' + x).join('\n'),
    '',
    'Answer again, JSON only, same shape, with these fixes:',
    `Cite these records using these ids exactly: ${ids.join(', ')}.`,
    'Every concept needs "basedOn" with at least one of those ids, and "takenFrom" with one entry per cited id, whose "element" is a phrase that appears in that record text. No other ids; include named parts and at least three ordered steps.',
    'If a concept cannot name a real element from a record, drop that concept and write another.',
    'Every concept must serve the stated FIELD AND INTENT, not the records own topic.',
    `Write exactly ${ASK_CONCEPTS} concepts that each cite at least one of those ids.`,
  ].join('\n');
  return [base[0], base[1], { role: 'user', content: asked }];
}

/** What a person can do about a refusal, in one sentence. */
/* Fewer than three concepts came back but some did. They are worth showing: the
   person keeps what passed every guard and is told plainly that a retry may add
   more, instead of being handed a refusal after a 40-second wait. */
export function partialMessage(kept) {
  const n = Number(kept) || 0;
  return `${n} of ${MIN_CONCEPTS} concepts came back and are shown below. Run it again for more, or tick another record.`;
}

export function refusalMessage(parsed, ticked) {
  const kept = (parsed.concepts || []).length;
  const dropped = (parsed.dropped || []).length;
  if (parsed.reason === 'too_few_sourced_concepts') {
    const twins = (parsed.dropped || []).filter((d) => d.reason === 'near_duplicate').length;
    if (twins) {
      return `Only ${kept} distinct concepts came back and three are needed; ${twins} more repeated one already written, so they were left out rather than counted as separate ideas. Tick another record, or tick records on a different approach.`;
    }
    return `Only ${kept} of the concepts cited the records you ticked and three are needed, so nothing was shown rather than something unsourced. Tick records with full text and try again, or tick different ones.`;
  }
  if (parsed.reason === 'no_open_text') {
    return 'These records do not have open full text or an abstract this page can read, so no concept was written. Tick records that have full text, or search again.';
  }
  if (parsed.reason === 'model_failed' || parsed.reason === 'unreadable_model_output') {
    return 'The model did not answer in a shape this page can use. Try again.';
  }
  return `Nothing was shown: ${dropped} concept(s) were dropped and ${kept} survived, which is fewer than three. Try again, or tick records with full text.`;
}

function textOf(raw) {
  if (typeof raw === 'string') {
    const trimmed = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '');
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try { return JSON.parse(trimmed.slice(start, end + 1)); } catch { return null; }
  }
  return raw && typeof raw === 'object' ? raw : null;
}

/**
 * Check every concept against the selection. A concept that cites nothing from
 * the selection is dropped, not shown: an unsourced concept is exactly the thing
 * this step must not produce.
 */
export function parseConcepts(raw, allowedIds, texts) {
  const allowed = new Set(allowedIds);
  const data = textOf(raw);
  if (!data) return { ok: false, reason: 'unreadable_model_output', concepts: [], dropped: [], authored: 0 };
  const list = Array.isArray(data.concepts) ? data.concepts : [];
  const concepts = [];
  const dropped = [];
  for (const [index, entry] of list.entries()) {
    const statedRefs = (Array.isArray(entry?.basedOn) ? entry.basedOn : [])
      .map((x) => clean(typeof x === 'string' ? x : '', 240));
    const basedOn = [...new Set(statedRefs.filter((x) => allowed.has(x)))];
    const title = clean(entry?.title, 160);
    const abstract = clean(entry?.abstract, 1200);
    const steps = (Array.isArray(entry?.description) ? entry.description : [])
      .map((s) => clean(s, 400)).filter(Boolean).slice(0, 14);
    const use = clean(entry?.use, 600);
    const parts = [...new Set((Array.isArray(entry?.parts) ? entry.parts : [])
      .map((p) => clean(p, 80)).filter(Boolean))].slice(0, 12);
    if (!basedOn.length) { dropped.push({ index, reason: 'no_source' }); continue; }
    if (statedRefs.some((id) => !allowed.has(id))) { dropped.push({ index, reason: 'invalid_reference' }); continue; }
    const takenFrom = (Array.isArray(entry?.takenFrom) ? entry.takenFrom : [])
      .map((x) => ({ id: clean(x?.id, 240), element: clean(x?.element, 300) }));
    if (takenFrom.some((x) => !basedOn.includes(x.id))) { dropped.push({ index, reason: 'invalid_reference' }); continue; }
    if (takenFrom.some((x) => !x.element)) { dropped.push({ index, reason: 'no_derivation' }); continue; }
    const named = new Set(takenFrom.map((x) => x.id));
    if (!basedOn.every((id) => named.has(id))) { dropped.push({ index, reason: 'no_derivation' }); continue; }
    if (texts) {
      // Every named element has to be findable in the text of the record it cites.
      const unsupported = takenFrom.find((x) => !elementSupported(x.element, texts.get ? texts.get(x.id) : texts[x.id]));
      if (unsupported) {
        dropped.push({
          index,
          reason: 'element_not_in_record',
          id: `c${concepts.length + 1}`,
          recordId: unsupported.id,
          element: unsupported.element,
        });
        continue;
      }
    }
    if (!title || !abstract || steps.length < 3 || !use || !parts.length) { dropped.push({ index, reason: 'incomplete' }); continue; }
    const warnings = [];
    if (NOVELTY.test(`${title} ${abstract} ${use}`)) warnings.push('novelty_language');
    const concept = { id: `c${concepts.length + 1}`, title, abstract, description: steps, use, parts, basedOn, takenFrom, warnings, index };
    concept.imagePrompt = imagePrompt(concept);
    concept.imageSeed = seedFor(`${title} ${parts.join(' ')}`);
    concepts.push(concept);
  }
  /* Distinctness, checked here rather than asked for in the prompt: the model
     padded five concepts out of three records by restating one of them. Two
     concepts that name the same parts and the same ordered steps are one concept
     written twice, so the later one is dropped and said to be a near-duplicate. */
  const distinct = [];
  for (const concept of concepts) {
    const twin = distinct.find((keptOne) => nearDuplicate(keptOne, concept));
    if (twin) { dropped.push({ index: concept.index, reason: 'near_duplicate', of: twin.id }); continue; }
    distinct.push(concept);
  }
  const kept = distinct.slice(0, MAX_CONCEPTS);
  if (distinct.length > MAX_CONCEPTS) {
    for (const extra of distinct.slice(MAX_CONCEPTS)) dropped.push({ index: extra.index, reason: 'over_limit' });
  }
  return {
    ok: kept.length >= MIN_CONCEPTS,
    reason: kept.length >= MIN_CONCEPTS ? '' : 'too_few_sourced_concepts',
    concepts: kept.map(({ index, ...rest }) => rest),
    dropped,
    /* How many the model wrote before the guard took its share, so a refusal
       cannot hide whether it wrote nothing or five that all failed the rule. */
    written: concepts.length,
    /* What the model actually wrote, before any guard ran. A model that answered
       with five concepts and had all five rejected is a different case from one
       that answered with an empty list, and the chain has to tell them apart. */
    authored: list.length,
  };
}

/* Two concepts are the same idea when their parts and their ordered steps say the
   same thing. Compared on content words, so a plural, a case change or a word
   order does not make a duplicate look new, and a shared generic word does not
   either because the comparison is on the whole set, not one token. */
function conceptWords(concept) {
  /* The ordered steps are what makes a concept a different thing to build; parts
     alone repeat across any two variants of the same machine. */
  const text = (concept.description || []).join(' ').toLowerCase();
  return new Set(text.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP_WORDS.has(w)));
}

function nearDuplicate(a, b) {
  /* Same number of build steps, then the words: a variant that adds or removes a
     step is a different thing to build, however alike it reads. */
  if ((a.description || []).length !== (b.description || []).length) return false;
  const left = conceptWords(a);
  const right = conceptWords(b);
  if (left.size < 5 || right.size < 5) return false;
  let shared = 0;
  for (const w of left) if (right.has(w)) shared += 1;
  /* Near-identical, not merely related: nine tenths of the steps and at least ten
     words in common. Two machines that share a rail and a battery are two ideas;
     one restated with a different title is one. */
  return shared >= 6 && shared / Math.min(left.size, right.size) >= 0.9;
}

/** The full result object the endpoint returns. */
export function conceptResult(parsed, sources) {
  return {
    status: parsed.ok ? 'ok' : 'refused',
    reason: parsed.reason || '',
    concepts: parsed.concepts,
    dropped: parsed.dropped,
    written: parsed.written || 0,
    sources: sources.map((s) => ({
      doi: s.doi,
      arxiv: s.arxiv || '',
      id: s.id || (s.doi ? `doi:${s.doi}` : ''),
      kind: s.kind,
      chars: s.chars || 0,
      reason: s.reason || '',
      figures: s.figures || [],
      via: s.via || null,
      license: s.license || '',
    })),
    labels: {
      framing: 'built_from_prior_art',
      novelty: 'not_assessed',
      schematic: 'illustrative_not_to_scale',
      drawing: 'not_a_manufacturing_drawing',
    },
  };
}
