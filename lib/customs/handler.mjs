// The request the page makes, in one place, so the same code runs in a test and
// behind the route.

import { buildAnswer } from './estimate.mjs';
import { loadAgreements } from './agreements.mjs';
import { describeImage } from './vision.mjs';
import { createLadder, createBudget, readBlock } from './ladder.mjs';
import { fetchViaBrowser } from './ladder.mjs';
import { findCodeInLine, compareReadings } from './disagreement.mjs';

const MAX_TEXT = 2000;

// One ladder per isolate, so the day's browser-minutes are counted across
// requests. Without KV the count only covers this isolate, which the budget
// reports rather than hides.
const shared = { ladder: null, key: null };
function ladderFor(env) {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID || env.CF_ACCOUNT_ID || null;
  const token = env.BROWSER_RENDERING_TOKEN || env.CF_BROWSER_TOKEN || null;
  const key = `${accountId || ''}|${Boolean(env.CUSTOMS_KV)}`;
  if (shared.ladder && shared.key === key) return shared.ladder;
  const budget = createBudget({ kv: env.CUSTOMS_KV || null });
  shared.ladder = createLadder({
    browser: accountId && token ? (u) => fetchViaBrowser(u, { accountId, token }) : null,
    budget,
  });
  shared.key = key;
  return shared.ladder;
}

/* A code as the authority prints it, and as the page cites it. The declaration groups
   the digits 39/26/90/90/15; a broker writes 3926.90.90.15; the plain ten digits are the
   same line. Whatever the separators, the digits are the code. */
const CODE_SEPARATORS = /[\s.\-/]/g;
const CODE_ONLY = /^[\d\s.\-/]+$/;

/* The same code in Arabic-Indic or Persian digits. A reader on an Arabic keyboard types
   ٨٧٠٢٢٠٠٠١٠ and means the same line; the page normalises before it dispatches, and this
   normalises again for any other caller of the route, so a code is never read as a
   description because of the digits it was written in. */
function asciiDigits(s) {
  return String(s == null ? '' : s)
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

function looksLikeCode(input) {
  const text = asciiDigits(input);
  if (!CODE_ONLY.test(text)) return false;
  return /^\d{4,10}$/.test(text.replace(CODE_SEPARATORS, ''));
}

/* An engine capacity in the sentence. A banded charge needs it and the page has
   no field for it, so the one box is where it comes from: "a 1600cc diesel car",
   "1.6 litre". Only units that mean engine size are read, and the value is used
   only by a charge that asks for a capacity, so a bottle of oil in litres never
   becomes an engine. */
const CC_RE = /(\d{1,5}(?:[.,]\d{1,3})?)\s*(?:cc|cm3|cm\u00b3|c\.c\.|\u0633\u0645\s*3|\u0633\u0645\u0663|\u0633\u064a\s*\u0633\u064a)(?![\p{L}\p{N}])/giu;
const LITRE_RE = /(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:litres|liters|litre|liter|lt|l|\u0644\u062a\u0631)(?![\p{L}\p{N}])/giu;

export function engineCapacityFrom(text) {
  const s = String(text || '');
  /* These two are global, so their lastIndex carries between calls: a page that
     read a capacity once would stop reading the next one. Reset before each. */
  CC_RE.lastIndex = 0;
  LITRE_RE.lastIndex = 0;
  const cc = CC_RE.exec(s);
  if (cc) {
    const n = Number(String(cc[1]).replace(',', '.'));
    if (Number.isFinite(n) && n >= 50 && n <= 20000) return Math.round(n);
  }
  const litres = LITRE_RE.exec(s);
  if (litres) {
    const n = Number(String(litres[1]).replace(',', '.'));
    if (Number.isFinite(n) && n > 0 && n <= 20) return Math.round(n * 1000);
  }
  return null;
}

export function kindOf(body) {
  const input = String(body.input || '').trim();
  if (body.image) return 'image';
  /* A tariff code with its dots and spaces is still a code. The page posts kind=text
     for whatever is typed in the one box, so "8504.40.90.10" pasted from a broker's
     email was read as a description and came back no_match, while the same digits
     without separators answered the line. Digits cannot be a description. */
  if (body.kind === 'text' && looksLikeCode(input)) return 'code';
  if (body.kind) return body.kind;
  if (/^https?:\/\//i.test(input)) return 'link';
  if (looksLikeCode(input)) return 'code';
  return 'text';
}

/* The rows an agreement prints for one line, added to the line before it is priced.
   The chapter the route already loads carries the ordinary columns only, so without this
   a named treatment had no row to price and the answer was the ordinary rate however the
   reader set the control. A shard that cannot be read leaves the line exactly as it was:
   a missing preference must never turn into an invented one. */
async function withTreatmentRows(line, treatment, deps, jurisdiction) {
  const code = String(line.code || '');
  if (!/^\d{4,}$/.test(code)) return line;
  const market = String(jurisdiction || '').toLowerCase();
  const url = `${deps.baseUrl || ''}/data/tariffs/${market}/chapters/ch-${code.slice(0, 2)}.pref-${treatment.toLowerCase()}.json`;
  try {
    const res = await fetch(url);
    if (!res || !res.ok) return line;
    const rows = await res.json();
    const hits = (Array.isArray(rows) ? rows : []).filter((r) => String(r.national_code) === code
      && String(r.origin_scope || '').trim().toUpperCase() === treatment);
    if (!hits.length) return line;
    const existing = Array.isArray(line.components) ? line.components : [];
    const already = new Set(existing.map((c) => `${c.component}|${String(c.origin_scope || '').toUpperCase()}`));
    const add = hits
      .filter((r) => !already.has(`${r.component}|${treatment}`))
      /* The chapter rows carry a selector that says how they are chosen; a shard row is the
         same fact without one, and every later step reads the selector to tell an agreement
         rate from the ordinary one. Without it the row would be listed and never applied. */
      .map((r) => (r.selector ? r : { ...r, selector: { by: 'origin', scope: treatment } }));
    return add.length ? { ...line, components: [...existing, ...add] } : line;
  } catch {
    return line;
  }
}

export async function handleEstimate(body, deps) {
  const { classifier, env = {} } = deps;

  const jurisdiction = String(body.jurisdiction || 'EG').toUpperCase();
  /* Two countries compute a total, and only two. Australia is priced from its own
     store plus three components whose sources are named in jurisdictions.mjs;
     the rest stay rate-only, because a consumption tax that varies by state (US)
     or by member state (EU) cannot be turned into one honest number here. The
     United Kingdom and Canada answer too, with the rate their own schedules
     print and no total, for the same reason. */
  const PRICED = new Set(['EG', 'AU', 'GB', 'CA']);
  const ANSWER_CURRENCY = { AU: 'AUD', GB: 'GBP', CA: 'CAD' }[jurisdiction] || 'EGP';
  if (!PRICED.has(jurisdiction)) {
    return {
      ok: false,
      error: {
        code: 'jurisdiction_not_ready',
        message: `the markets this page answers are ${[...PRICED].join(', ')}: Egypt and Australia with an amount, the others with the rate their schedules print`,
        needs: 'for another country: its duty rate, its import VAT or sales tax and what that tax is charged on, and which origin column applies',
      },
    };
  }
  /* The money has to end up in EGP, because every published rate is a
     percentage of the customs value. A value given in another currency is
     converted here, at a reference rate read live when the request arrives, and
     the rate travels back with the answer so the page can print it and its
     date. A value given in another currency is never converted at a rate
     nobody can name: no rate, no answer. */
  const currency = String(body.value?.currency || ANSWER_CURRENCY).toUpperCase();
  /* An amount is a number the reader typed, or it is nothing. Number() turned true into 1,
     [5] into 5, "1e9" into a billion and "-100" into a negative invoice that was then priced
     as if it were 100; a string that was not a number became NaN and travelled into a total.
     Every amount now has to be a finite, non-negative number within bounds, or the answer
     refuses and names the field. */
  const MAX_AMOUNT = 1000000000;
  const amountOf = (raw, field) => {
    if (raw == null || raw === '') return { ok: true, value: 0 };
    if (typeof raw === 'boolean' || Array.isArray(raw) || typeof raw === 'object') {
      return { ok: false, field, why: 'not a number' };
    }
    const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
    if (!Number.isFinite(n)) return { ok: false, field, why: 'not a number' };
    if (n < 0) return { ok: false, field, why: 'negative' };
    if (n > MAX_AMOUNT) return { ok: false, field, why: 'too large' };
    return { ok: true, value: Math.round(n * 100) / 100 };
  };
  const amounts = {};
  for (const field of ['invoice', 'freight', 'insurance']) {
    const got = amountOf(body.value?.[field], field);
    if (!got.ok) {
      return {
        ok: false,
        error: {
          code: 'bad_amount',
          message: `the ${field} is ${got.why === 'not a number' ? 'not a number' : got.why === 'negative' ? 'negative' : 'too large'}: give a plain amount in digits, not negative, under 1,000,000,000`,
          field,
        },
      };
    }
    amounts[field] = got.value;
  }
  const given = amounts;
  let fx = null;
  let values = { ...given, currency: ANSWER_CURRENCY };
  if (currency !== ANSWER_CURRENCY) {
    const resolved = typeof deps.resolveFx === 'function' ? await deps.resolveFx(currency, ANSWER_CURRENCY) : null;
    const rate = resolved && resolved.ok ? Number(resolved.rate) : 0;
    if (!(rate > 0)) {
      return {
        ok: false,
        error: {
          code: 'fx_unavailable',
          message: `the value was given in ${currency} and no live reference rate could be read, so nothing was converted and no amount is shown`,
          needs: `either the value in ${ANSWER_CURRENCY}, or a moment when the rate source answers, or the rate the declaration will use, with its date`,
          tried: resolved && resolved.error ? resolved.error.tried || null : null,
        },
      };
    }
    const conv = (v) => Math.round(v * rate * 100) / 100;
    values = {
      invoice: conv(given.invoice),
      freight: conv(given.freight),
      insurance: conv(given.insurance),
      currency: ANSWER_CURRENCY,
    };
    fx = {
      base: currency,
      quote: ANSWER_CURRENCY,
      rate,
      as_of: (resolved && resolved.as_of) || null,
      fetched_at: (resolved && resolved.fetched_at) || null,
      source: resolved && resolved.source
        ? { name: resolved.source.name, url: resolved.source.url, licence: resolved.source.licence, attribution: resolved.source.attribution || null }
        : null,
      given,
      converted: { invoice: values.invoice, freight: values.freight, insurance: values.insurance },
    };
  }
  values.quantity = Number(body.quantity?.value ?? body.quantity ?? 0);
  /* Where the customs value came from. A price read off a page is transferred
     only when the person gave no value and only when it is already in EGP, and
     the answer says so, so a page price can never become the value silently. */
  const hasUserValue = ['invoice', 'freight', 'insurance'].some((k) => Number(values[k]) > 0);
  let valueFrom = hasUserValue ? { kind: 'you' } : null;

  const kind = kindOf(body);
  const input = String(body.input || '').trim();
  const origin = body.origin ? String(body.origin).trim().toUpperCase() : null;
  /* The agreement the reader named. The store keeps an agreement's rows in their own shard -
     a whole chapter's preferences for every agreement run to tens of megabytes - so naming one
     is also what makes it cheap to price: one small file, one line. */
  const treatment = body.treatment ? String(body.treatment).trim().toUpperCase() : null;
  const top = Math.min(Math.max(Number(body.top || 5), 1), 10);

  let read = { kind };
  let text = input;
  let cls;
  let classifiedText = null;

  if (kind === 'image') {
    const described = await (deps.describeImage || describeImage)(body.image, env);
    if (!described.ok) {
      return { ok: false, error: { code: 'image_not_read', message: described.reason, needs: described.needs || null, ...(described.cause ? { cause: described.cause } : {}) } };
    }
    read = { kind: 'image', text_used: described.description, provider: described.provider };
    classifiedText = described.description;
    cls = await classifier.byText(classifiedText, { topLines: top });
  } else if (kind === 'link') {
    /* The ladder: a plain fetch, then the free reader, then a browser. It stops
       at the first rung that returns a real item, and a page that returned
       nothing is never classified from. */
    const readLink = deps.readLink || ladderFor(env);
    const got = await readLink(input, { browser: Boolean(deps.browser) });
    if (got.ok) {
      const page = got.page;
      read = readBlock({ kind: 'link', page, tried: got.tried, url: input });
      /* The product's own name, not the whole page. A page read in a browser comes back as its
         title followed by the shop's specification dump, and the head noun was taken from the
         dump: a Xiaomi phone was refused because nothing in the tariff is described as "Si",
         from "Battery: Si/C Li-Ion", and a Samsung one on "Display". The title is the only line
         on a shop's page that names the thing being sold; the rest describes its parts. A page
         with no title at all is classified on the whole read, and a title that names nothing the
         schedule prints refuses by that name, which is the honest answer. */
      const named = String(page.title || '').trim();
      classifiedText = named.length >= 3 ? named : page.text;
      read.words_used = classifiedText;
      cls = await classifier.byText(classifiedText, { topLines: top });
      /* A price read off the page is offered, never taken. The listing's currency is the
         shop's, not the reader's, and a scraped figure that becomes the invoice is a number
         nobody agreed to. It travels back as a suggestion the reader can accept. */
      if (!hasUserValue && page.price && page.price.currency === 'EGP') {
        valueFrom = { kind: 'page_suggested', as_printed: page.price.as_printed, amount: page.price.amount,
          note: 'the page printed this price; it is not used until you enter it' };
      } else if (!hasUserValue && page.price) {
        valueFrom = { kind: 'page_not_egp', as_printed: page.price.as_printed, currency: page.price.currency || null };
      }
    } else {
      /* Nothing was read, so nothing is classified from it. If the person pasted
         the title beside the link, that is classified and labelled as theirs. */
      const typed = String(body.title || body.text || '').trim();
      if (!typed) {
        return {
          ok: false,
          error: got.error,
          read: { kind: 'link', url: input, source: null, page_read: false, tried: got.tried, check: 'Nothing was read from the page, so nothing was classified from it.' },
        };
      }
      read = readBlock({ kind: 'link', page: null, tried: got.tried, typed, url: input });
      read.words_used = typed;
      read.missing = ['the page itself was not read'];
      classifiedText = typed;
      cls = await classifier.byText(classifiedText, { topLines: top });
    }
  } else if (kind === 'code') {
    cls = await classifier.byCode(asciiDigits(input));
  } else {
    if (!input) return { ok: false, error: { code: 'empty', message: 'nothing was given to classify' } };
    if (input.length > MAX_TEXT) return { ok: false, error: { code: 'too_long', message: `describe it in ${MAX_TEXT} characters or fewer` } };
    /* A pasted supplier line often carries the code the supplier printed beside its title, and
       26.5% of the supplier pages read for the benchmark print a code that contradicts their own
       title. The digits are not a description, so the words are what get classified; the code is
       read separately and the two readings compared. When they point at different headings the
       answer says so, with both headings, and marks neither as correct. */
    const found = findCodeInLine(input);
    const classified = found.found && !found.ambiguous ? found.rest : input;
    read = { kind: 'text', text_used: classified };
    if (found.found) read.code_in_line = found.code;
    classifiedText = classified;
    cls = await classifier.byText(classifiedText, { topLines: top });
    if (found.found) {
      try {
        const disagreement = await compareReadings({ found, cls, classifier });
        if (disagreement) read.code_disagreement = disagreement;
      } catch {
        /* The comparison is a warning, not the answer: if it cannot be made, the answer stands
           without it rather than failing or inventing one. */
      }
    }
  }

  // ---- pick the line -------------------------------------------------------
  let line = null;
  let candidates = [];

  if (kind === 'code') {
    if (cls.status === 'code' || cls.status === 'code_prefix') {
      const lines = cls.lines || [];
      // A bare heading returns every line under it; the first is the answer and
      // the rest are shown, because a heading alone does not pick a line.
      line = lines[0];
      candidates = lines.slice(0, top).map((l) => ({
        code: l.code, description_ar: l.ar, description_en: l.en ?? '', duty: l.duty?.raw ?? null, vat: l.vat?.raw ?? null,
      }));
      if (lines.length > 1) {
        return {
          ok: true,
          needs_choice: true,
          message: `${lines.length} published lines sit under ${input}. Pick one, or describe the product and let the engine narrow it.`,
          candidates,
          read,
        };
      }
    } else {
      return { ok: false, error: { code: cls.status, message: `no published line for ${input}`, chapter: cls.chapter || null } };
    }
  } else {
    if (!cls.candidates || !cls.candidates.length) {
      /* The word lists found nothing. A classifier trained on the schedule's own
         descriptions gets one say before the page refuses, and only when it is
         sure enough to be worth a reader's time. It names a heading, never a
         line and never a rate, and the answer says plainly that it is a guess. */
      const guess = (() => {
        if (!deps.trained || typeof deps.trained.rank !== 'function') return null;
        // The exported model was trained on English catalogue text, not Arabic
        // or raw URLs. Run on the same actual product words as the primary reader.
        const words = String(classifiedText || '').trim();
        if (!words || words.length > MAX_TEXT || /^https?:\/\//i.test(words) || !/[a-z]{3,}/i.test(words) ||
            /[\p{Script=Arabic}]/u.test(words)) return null;
        const ranked = deps.trained.rank(words, 3);
        const top1 = ranked && ranked[0];
        /* 0.8, not 0.5. The model's own bands were measured on the schedule's own
           descriptions, which is the population it learned from: there, at 0.8 and
           above it is right 88 times in 100. On the 300 held-out real supplier
           titles in data/customs/benchmark it is right 14 times in 52 at the same
           band, 26.9%, and 57 of 300 top-1 across every band. So the threshold
           limits suggestions and nothing more, and the answer says so without a
           number a reader could take for a probability. */
        // This threshold limits suggestions; it is not calibrated accuracy.
        if (!top1 || typeof top1.heading !== 'string' || !/^\d{4}$/.test(top1.heading) ||
            typeof top1.confidence !== 'number' || !Number.isFinite(top1.confidence) ||
            top1.confidence < 0.8 || top1.confidence > 1) return null;
        return top1;
      })();
      if (guess) {
        const store = typeof deps.getChapterFor === 'function' ? deps.getChapterFor(jurisdiction) : deps.getChapter;
        try {
          const data = await store(guess.heading.slice(0, 2));
          const lines = (data.lines || []).filter((l) => String(l.code).startsWith(guess.heading)).slice(0, top);
          if (lines.length) {
            const metrics = deps.trained.metrics || {};
            return {
              ok: true,
              needs_choice: true,
              suggested: true,
              message: `Nothing in the published schedule is described closely enough to put a line in front of you. A classifier trained on ${deps.trained.rows} published descriptions suggests heading ${guess.heading}. This is an unverified model guess from an English catalogue, not a classification or a probability of correctness. Check the line below before using it, or describe the product again with what it is made of.`,
              candidates: lines.map((l) => ({
                code: l.code, description_ar: l.ar, description_en: l.en ?? '', duty: l.duty?.raw ?? null, vat: l.vat?.raw ?? null,
              })),
              classification: {
                status: 'suggested',
                confidence: guess.confidence,
                confidence_kind: 'uncalibrated_model_score',
                alternatives: [],
                alias_hits: [],
                headings: [guess.heading],
                model: {
                  rows: deps.trained.rows,
                  headings: deps.trained.headings,
                  top1: metrics.top1 ?? null,
                  top5: metrics.top5 ?? null,
                  evaluation_scope: 'internal_catalog_split_not_independent',
                },
              },
              read,
            };
          }
        } catch { /* no chapter for that heading: fall through to the refusal */ }
      }
      return {
        ok: false,
        error: {
          code: 'no_match',
          /* When the classifier can name the product the sentence was about, the
             refusal says which word it could not place. "That could not be read
             as a product" leaves a reader with nothing to change; the word does. */
          message: cls.head
            ? `nothing in the published schedule is described as "${cls.head}"`
            : 'nothing in the published schedule matches that description closely enough to put a line in front of you',
          head: cls.head || null,
          headings: cls.headings || [],
        },
        read,
      };
    }
    candidates = cls.candidates.map((c) => ({
      code: c.code, description_ar: c.ar, description_en: c.en ?? '', duty: c.duty?.raw ?? null, vat: c.vat?.raw ?? null,
      score: c.score, matched_terms: c.matched?.slice(0, 8) || [],
    }));
    /* Words that fit several published lines at different rates are not a line.
       Settling on the top score here is how "paracetamol 500 mg, 120 boxes, from
       China" came back as wooden cable reels with a number under it: a confident
       wrong line is worse than an honest refusal, because the reader has no
       reason to doubt it. The candidates go back with the words that matched, so
       the page can ask which one it is. */
    if (cls.status === 'ambiguous') {
      return {
        ok: true,
        needs_choice: true,
        message: 'That description fits more than one published line, so no line is being put in front of you as the answer. Pick the one that is the product, or say what it is made of and what it is used for.',
        candidates,
        classification: {
          status: cls.status,
          confidence: cls.confidence ?? null,
          alternatives: candidates.slice(1),
          alias_hits: cls.aliasHits || [],
          headings: (cls.headings || []).slice(0, 4),
        },
        read,
      };
    }
    const first = cls.candidates[0];
    const ch = first.code.slice(0, 2);
    const store = typeof deps.getChapterFor === 'function' ? deps.getChapterFor(jurisdiction) : deps.getChapter;
    const data = await store(ch);
    line = data.lines.find((l) => l.code === first.code);
  }

  const classification = {
    status: cls.status,
    confidence: cls.confidence ?? null,
    alternatives: candidates.slice(1),
    alias_hits: cls.aliasHits || [],
    headings: (cls.headings || []).slice(0, 4),
  };

  /* The agreement coverage file decides whether a preferential row belongs to
     this origin at all. When it cannot be read the answer says so rather than
     falling back to a rate that was never checked against a country list. */
  let agreements = null;
  let agreementsError = null;
  try {
    agreements = await loadAgreements({ baseUrl: deps.baseUrl || '' });
  } catch (e) {
    agreementsError = e && e.message ? e.message : 'the agreements coverage file could not be read';
  }

  /* The capacity is read from whatever the reader wrote, whichever door the text
     came through: a description, a link's typed title, or an image's description. */
  const engineCapacityCc = Number(body.engine_capacity_cc) > 0
    ? Math.round(Number(body.engine_capacity_cc))
    : engineCapacityFrom(kind === 'image' ? (read.text_used || '') : input);

  if (treatment && line) line = await withTreatmentRows(line, treatment, deps, jurisdiction);

  const answer = buildAnswer({ line, values, classification, read, jurisdiction, asOf: line.effective_from || null, origin, treatment, fx, valueFrom, agreements, engineCapacityCc });
  if (agreementsError) {
    answer.agreements_unavailable = agreementsError;
    answer.notes = [
      `No agreement rate was checked for this answer: ${agreementsError}. The rates printed on the line are shown as printed.`,
      ...(answer.notes || []),
    ];
  }
  return { ok: true, ...answer };
}

/* The refusal every customs route gives to anything but POST. One body, so the routes differ in the
 * example they print and in nothing else - a copy of this sentence per route is how two of them end
 * up disagreeing about what the route takes. The headers match the routes' own json(): a refusal is
 * still a JSON answer, and a cached one would keep telling people the wrong thing about the method. */
export function methodRefusal(example) {
  return new Response(JSON.stringify({
    ok: false,
    error: { code: 'method', message: `POST a JSON body: ${example}` },
  }, null, 2), {
    status: 405,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
